import { isAgentKind } from "@/lib/permissions/agent-policy";
import { accessBlockForUser } from "@/lib/platform/access-block";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { signSessionJwt, verifySessionJwt } from "@/lib/auth/session-token";
import { isPlatformAdmin } from "@/lib/platform/admins";
import { supportSessionAllows } from "@/lib/platform/support-access";
import { adultDeclarationPending } from "@/lib/auth/age";
import {
  readSupportClaim,
  type SupportClaim,
} from "@/lib/platform/support-session";
import {
  getEffectivePermissions,
  countActiveUsersManagers,
  membershipAuthzSelect,
  toMembershipAuthz,
  type MembershipAuthz,
} from "@/lib/permissions/repository";
import {
  chooseActiveMembership,
  readActiveTenantHint,
} from "@/lib/tenant/active-membership";
import { PLATFORM_TENANT_ID } from "@/lib/platform/bootstrap-master";
import { can, hasAnyPermissionExcept } from "@/lib/permissions/engine";
import type {
  PermissionAction,
  PermissionScope,
} from "@/lib/permissions/catalog";

const COOKIE_NAME = "blog_session";
const TOKEN_MAX_AGE = 60 * 60 * 24 * 7; // 7 dias
/** "Permanecer logado neste PC": no máximo 10 dias, depois o cookie expira. */
export const STAY_LOGGED_IN_MAX_AGE = 60 * 60 * 24 * 10;
/** Sem permanecer logado, o cookie morre ao fechar o navegador; o token
 *  mesmo assim não passa de 12 h se o navegador ficar aberto. */
const BROWSER_SESSION_MAX_AGE = 60 * 60 * 12;

export interface JWTPayload {
  userId: number;
  email: string;
  role: string;
  /** SEC-002: finalidade do token. Ausente só em sessões legadas. */
  typ?: "session";
  /** SEC-007: id do token (revogação individual). Ausente em legadas. */
  jti?: string;
  /** Claims padrão do JWT — presentes no token decodificado mesmo sem
   * declarados aqui; nomeados explicitamente só para o check de "revogar
   * sessões" (sessionsInvalidatedAt vs. iat) em getCurrentUser. */
  iat?: number;
  exp?: number;
  /**
   * Sessão de SUPORTE do Master da LeadForge (Feature-030): escritório
   * escolhido e a entrada que a abriu. Somente leitura, curta (1 h) e só para
   * usuário da allowlist de plataforma; exige o cookie-marca
   * `SUPPORT_FLAG_COOKIE` (sem ele a sessão não vale).
   */
  support?: { tenantId: string; entryId: string; demo?: boolean };
}

/** Marca do modo suporte: o middleware recusa escrita em `/api` com ela. */
export const SUPPORT_FLAG_COOKIE = "lp_support";
export const SUPPORT_SESSION_MAX_AGE = 60 * 60; // 1 h

/* ---------- Senhas ---------- */

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/* ---------- Tokens ---------- */

/** Token de SESSÃO (`typ: "session"`, HS256). Nunca usar para outra
 * finalidade — ver SEC-002 em `auth/session-token.ts`. */
export function signToken(
  payload: JWTPayload,
  expiresInSeconds: number = TOKEN_MAX_AGE,
): string {
  return signSessionJwt(payload, expiresInSeconds);
}

/** Só aceita token de sessão: algoritmo, expiração e finalidade verificados.
 * JWT_SECRET ausente estoura alto (erro 500 logado), não vira "token
 * inválido" (401 silencioso) — BUG-002. */
export function verifyToken(token: string): JWTPayload | null {
  return verifySessionJwt(token);
}

/* ---------- Cookie de sessão (httpOnly) ---------- */

export async function setSessionCookie(
  payload: JWTPayload,
  options?: {
    maxAgeSeconds?: number | null;
    /** BUG-012: instante em que as sessões foram revogadas. O token novo
     * nasce com `iat` no segundo SEGUINTE (arredondado para cima), então
     * vale depois da revogação, e os tokens antigos do mesmo segundo não. */
    issuedAfter?: Date | null;
  },
): Promise<void> {
  // Sem opção: os outros logins (troca de senha, suporte) seguem em 7 dias.
  // `null` = cookie de sessão. Número = essa duração, no máximo.
  const persistent =
    options?.maxAgeSeconds === undefined
      ? TOKEN_MAX_AGE
      : options.maxAgeSeconds;
  const token = signSessionJwt(
    payload,
    persistent ?? BROWSER_SESSION_MAX_AGE,
    options?.issuedAfter
      ? Math.ceil(options.issuedAfter.getTime() / 1000)
      : undefined,
  );
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(persistent != null ? { maxAge: persistent } : {}),
  });
}

/** Abre a sessão de suporte (somente leitura, 1 h) e grava o cookie-marca. */
export async function setSupportSessionCookie(
  payload: JWTPayload & {
    support: { tenantId: string; entryId: string; demo?: boolean };
  },
): Promise<void> {
  const token = signSessionJwt(payload, SUPPORT_SESSION_MAX_AGE);
  const cookieStore = await cookies();
  const base = {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SUPPORT_SESSION_MAX_AGE,
  };
  cookieStore.set(COOKIE_NAME, token, { ...base, httpOnly: true });
  cookieStore.set(SUPPORT_FLAG_COOKIE, "1", { ...base, httpOnly: true });
}

/**
 * SEC-007 — revoga, no servidor, a sessão de um token (logout). Antes o
 * logout só apagava o cookie: uma cópia do token seguia válida até expirar
 * (7 a 10 dias). Token com `jti`: só ESTA sessão é revogada (as de outros
 * dispositivos continuam). Token legado sem `jti`: revoga todas as sessões
 * do usuário (`sessionsInvalidatedAt`), o único jeito de matar esse token.
 * A revogação fica no Postgres (sobrevive a restart). Linhas vencidas são
 * apagadas aqui mesmo, sem job.
 */
export async function revokeSession(
  session: JWTPayload,
  now: Date = new Date(),
): Promise<void> {
  if (session.jti && session.exp) {
    await prisma.sessionRevocation.upsert({
      where: { jti: session.jti },
      create: {
        jti: session.jti,
        userId: session.userId,
        expiresAt: new Date(session.exp * 1000),
      },
      update: {},
    });
    await prisma.sessionRevocation.deleteMany({
      where: { expiresAt: { lt: now } },
    });
    return;
  }
  await prisma.user.update({
    where: { id: session.userId },
    data: { sessionsInvalidatedAt: now },
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  cookieStore.delete(SUPPORT_FLAG_COOKIE);
}

/** Escritório do modo suporte, ou `null` fora dele. */
export async function getSupportContext(): Promise<SupportClaim | null> {
  return readSupportClaim();
}

/**
 * Marca `lp_support` sem token de suporte válido: cookie de sessão ausente,
 * token sem claim `support`, inválido ou expirado. Sessão de suporte ainda
 * válida (claim presente e não vencido) não é órfã — o modo continua
 * somente leitura.
 */
export function supportFlagIsOrphan(
  flag: string | undefined,
  session: JWTPayload | null,
): boolean {
  return flag === "1" && session?.support == null;
}

/** Lê o cookie e confere o token. Não grava nada. */
async function readSessionCookie(): Promise<{
  cookieStore: Awaited<ReturnType<typeof cookies>>;
  session: JWTPayload | null;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return {
    cookieStore,
    session: token ? verifyToken(token) : null,
  };
}

/**
 * Apaga a marca órfã quando o contexto pode gravar cookie (route handler ou
 * server action). Em Server Component o `delete` estoura: a tela de login
 * chama POST /api/auth/logout. `getCurrentUser` passa por aqui.
 */
function dropOrphanSupportFlag(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
  session: JWTPayload | null,
): void {
  if (
    !supportFlagIsOrphan(cookieStore.get(SUPPORT_FLAG_COOKIE)?.value, session)
  ) {
    return;
  }
  try {
    cookieStore.delete(SUPPORT_FLAG_COOKIE);
  } catch {
    // Server Component: cookie só de leitura.
  }
}

export async function getSession(): Promise<JWTPayload | null> {
  const { cookieStore, session } = await readSessionCookie();
  dropOrphanSupportFlag(cookieStore, session);
  return session;
}

/** A página de login detecta a marca órfã sem tentar apagá-la no render. */
export async function hasOrphanSupportFlag(): Promise<boolean> {
  const { cookieStore, session } = await readSessionCookie();
  return supportFlagIsOrphan(
    cookieStore.get(SUPPORT_FLAG_COOKIE)?.value,
    session,
  );
}

/* ---------- Usuário atual + guards (server) ---------- */

/**
 * Usuário autenticado NO ESCRITÓRIO ATIVO desta requisição (PR 1B). Papel,
 * cargo, departamento principal e gestor vêm do vínculo (`TenantMembership`)
 * desse escritório — nunca dos campos globais do `User`, que são só espelho
 * para rollback. Sem escritório resolvido (nenhum vínculo, ou seleção
 * pendente), tudo fica no mínimo: `role = AUTHOR`, sem cargo, `tenantId`
 * nulo, e nenhuma permissão.
 */
export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  /** Papel legado (ADMIN|LAWYER|AUTHOR) NO ESCRITÓRIO ATIVO. `ADMIN` só por
   * vínculo `ACTIVE` daquele escritório, ou pela sessão de suporte da
   * plataforma (somente leitura). */
  role: string;
  bio: string | null;
  avatar: string | null;
  /** LEGADO — espelha `status === "ACTIVE"`. */
  active: boolean;
  status: string;
  /** Escritório ativo: o do vínculo escolhido, ou o da sessão de suporte. */
  tenantId: string | null;
  /** Vínculo do escritório ativo; nulo no modo suporte e sem escritório. */
  membershipId: string | null;
  /** `rbacStatus` do vínculo (`PENDING`/`ACTIVE`/`REVIEW`); nulo sem vínculo. */
  rbacStatus: string | null;
  roleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentId: number | null;
  primaryDepartmentName: string | null;
  managerId: number | null;
  mustChangePassword: boolean;
  /** Feature-049: conta sem declaração de maioridade (fora do modo suporte). */
  adultPending: boolean;
  /** Tipo da conta (`HUMAN` | `AI`). */
  kind: string;
}

/** RBAC de quem está sem escritório resolvido: nada. */
const NO_TENANT_RBAC = {
  role: "AUTHOR",
  tenantId: null,
  membershipId: null,
  rbacStatus: null,
  roleId: null,
  jobRoleName: null,
  primaryDepartmentId: null,
  primaryDepartmentName: null,
  managerId: null,
} as const;

type TenantRbacFields = Pick<
  CurrentUser,
  | "role"
  | "tenantId"
  | "membershipId"
  | "rbacStatus"
  | "roleId"
  | "jobRoleName"
  | "primaryDepartmentId"
  | "primaryDepartmentName"
  | "managerId"
>;

function rbacFromMembership(authz: MembershipAuthz): TenantRbacFields {
  return {
    role: authz.legacyRole,
    tenantId: authz.tenantId,
    membershipId: authz.membershipId,
    rbacStatus: authz.rbacStatus,
    roleId: authz.roleId,
    // BUG-010: cargo desativado (Role.isActive=false) não conta como cargo.
    jobRoleName: authz.jobRoleName,
    primaryDepartmentId: authz.primaryDepartmentId,
    primaryDepartmentName: authz.primaryDepartmentName,
    managerId: authz.managerUserId,
  };
}

/**
 * Modo suporte/demonstração (Feature-030/047.5): o escritório vem da sessão
 * assinada e já conferida em `supportSessionAllows`. O acesso é o da
 * PLATAFORMA (somente leitura, `ADMIN` para ver tudo), nunca de um vínculo —
 * o mesmo que a sessão de suporte sempre teve.
 */
function rbacFromSupport(tenantId: string): TenantRbacFields {
  return { ...NO_TENANT_RBAC, role: "ADMIN", tenantId };
}

/**
 * Usuário autenticado + status. Bloqueia INACTIVE/SUSPENDED (Épico 04) e
 * sessões revogadas (`sessionsInvalidatedAt` > `iat` do token — Épico 32).
 * INVITED passa (precisa poder logar para trocar a senha inicial — Épico 36).
 * Sempre busca fresco no banco — nenhum cache (Épico 62/63).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSession();
  if (!session) return null;
  if (session.support) {
    // Modo suporte: só com a marca que faz o middleware recusar escrita.
    // Sem ela, a sessão não vale.
    const flag = (await cookies()).get(SUPPORT_FLAG_COOKIE)?.value;
    if (flag !== "1") return null;
    // Feature-031.7: a trilha (`SupportEntry`) é a fonte de verdade da
    // sessão: precisa existir, não ter vencido e ser deste usuário e
    // escritório; apagar ou vencer a linha derruba a sessão na próxima
    // requisição. Feature-047.5: a linha também diz QUEM vale — Master da
    // plataforma (SUPPORT) ou o visitante da demonstração (DEMO).
    if (!(await supportSessionAllows(session.userId, session.support))) {
      return null;
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      bio: true,
      avatar: true,
      active: true,
      status: true,
      mustChangePassword: true,
      sessionsInvalidatedAt: true,
      // SEC-007: revogação desta sessão (logout), na MESMA consulta.
      sessionRevocations: session.jti
        ? { where: { jti: session.jti }, select: { jti: true }, take: 1 }
        : false,
      kind: true,
      adultDeclaredAt: true,
      // PR 1B: vínculos ativos, para o RBAC do escritório ativo (mesma
      // consulta). O modo suporte ignora os vínculos.
      tenantMemberships: {
        where: { active: true, tenant: { status: "ACTIVE" } },
        select: membershipAuthzSelect,
      },
    },
  });
  if (!user) return null;
  // Agente de IA não tem sessão de navegador, nem com um cookie válido.
  if (isAgentKind(user.kind)) return null;
  if (user.status === "INACTIVE" || user.status === "SUSPENDED") return null;
  if ((user.sessionRevocations?.length ?? 0) > 0) return null;
  // Feature-048.6: reembolso ou contratação pendente derrubam a sessão aberta
  // também (o Master em suporte/demonstração entra por outro caminho).
  if (!session.support && (await accessBlockForUser(prisma, user.id))) {
    return null;
  }
  if (
    user.sessionsInvalidatedAt &&
    session.iat &&
    user.sessionsInvalidatedAt.getTime() > session.iat * 1000
  ) {
    return null;
  }

  let rbac: TenantRbacFields = NO_TENANT_RBAC;
  if (session.support) {
    rbac = rbacFromSupport(session.support.tenantId);
  } else {
    const memberships = user.tenantMemberships;
    const choice = chooseActiveMembership(
      memberships,
      memberships.length > 1 ? await readActiveTenantHint() : undefined,
    );
    if (choice.kind === "one") {
      rbac = rbacFromMembership(toMembershipAuthz(choice.membership));
    }
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    bio: user.bio,
    avatar: user.avatar,
    active: user.status === "ACTIVE",
    status: user.status,
    ...rbac,
    mustChangePassword: user.mustChangePassword,
    // Feature-049: o Master em suporte/demonstração não declara pelo
    // escritório; quem entra com a própria conta, sim.
    adultPending: !session.support && adultDeclarationPending(user),
    kind: user.kind,
  };
}

/** Lança se não autenticado. Use em route handlers. */
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Não autenticado", 401);
  }
  return user;
}

/** Lança se não for ADMIN NO ESCRITÓRIO ATIVO (PR 1B: papel do vínculo). */
export async function requireAdmin() {
  const user = await requireAuth();
  if (user.role !== "ADMIN" || !user.tenantId) {
    throw new AuthError("Acesso restrito a administradores", 403);
  }
  // Feature-031.1: senha temporária (convite/reset) não abre integrações nem
  // configurações pela API — só a troca de senha, que usa `requireAuth()`.
  requireNoPendingPasswordChange(user);
  return user;
}

/**
 * Feature-031.2 — administrador da PLATAFORMA (allowlist `PLATFORM_ADMIN_USER_IDS`),
 * não o titular de um escritório. Para recursos globais, como a conta de
 * anúncios da Meta, que não pertencem a nenhum escritório.
 */
export async function requirePlatformAdmin() {
  const user = await requireAuth();
  requireNoPendingPasswordChange(user);
  // PR 1B: privilégio da PLATAFORMA, separado do escritório ativo — a
  // allowlist E o papel `ADMIN` no vínculo do escritório da plataforma. Ser
  // administrador de um escritório cliente não basta, e o escritório que a
  // pessoa está vendo agora não muda a resposta.
  const platformAdmin =
    isPlatformAdmin(user.id) &&
    (await prisma.tenantMembership.count({
      where: {
        userId: user.id,
        tenantId: PLATFORM_TENANT_ID,
        active: true,
        rbacStatus: "ACTIVE",
        legacyRole: "ADMIN",
        tenant: { status: "ACTIVE" },
      },
    })) > 0;
  if (!platformAdmin) {
    throw new AuthError("Acesso restrito à administração da plataforma", 403);
  }
  return user;
}

/**
 * BUG-009 (continuação): `mustChangePassword` só bloqueava a NAVEGAÇÃO por
 * página (gate no layout do painel) — uma chamada direta à API (curl/
 * Postman/token roubado com senha temporária) continuava funcionando
 * normalmente. Fecha esse buraco nos dois guards "de negócio"
 * (`requireStaff`/`requirePermission`), não em `requireAuth()` puro: assim,
 * a própria rota de troca de senha (`/api/painel/perfil/senha`, que só usa
 * `requireAuth()`) continua acessível para o usuário conseguir sair dessa
 * condição — sem precisar de uma allowlist de rotas exceptuadas espalhada
 * pelo código. Rotas que hoje só chamam `requireAuth()` diretamente (perfil,
 * dashboard, catálogos de leitura) não são afetadas por esta mudança —
 * registrado como lacuna residual menor em docs/FASE_2_CORRECOES.md, já que
 * fechar 100% exigiria decidir uma allowlist explícita para TODA rota do
 * painel, uma decisão de produto maior do que o necessário para esta rodada.
 */
function requireNoPendingPasswordChange(user: CurrentUser): void {
  if (user.mustChangePassword) {
    throw new AuthError(
      "Troque sua senha antes de continuar usando o sistema.",
      403,
    );
  }
  // Feature-049 (ECA Digital): mesmo portão dos guards "de negócio" — a rota
  // de completar usa só `requireAuth()` e continua alcançável.
  if (user.adultPending) {
    throw new AuthError(
      "Complete seu cadastro (data de nascimento e declaração de maioridade) para continuar.",
      403,
    );
  }
}

/** Cargos cujo template não representa equipe operacional interna — não
 * passam em `requireStaff()` mesmo com um cargo atribuído. */
const NON_STAFF_JOB_ROLES = new Set(["Cliente", "Editor do Blog"]);

/**
 * Restringe módulos operacionais/financeiros à equipe interna. Historicamente
 * só ADMIN/LAWYER passavam — ampliado (Épico 09-12) para qualquer cargo
 * novo que não seja explicitamente externo (Cliente) ou só-blog (Editor do
 * Blog), sem precisar editar cada uma das dezenas de rotas que já chamam
 * esta função: Secretaria/Assistente/Comercial/Estagiário agora passam aqui
 * também. A granularidade real (o que cada um pode EDITAR dentro do módulo)
 * continua vindo de `requirePermission`/`hasPermission` nas rotas que já
 * foram migradas para o sistema novo.
 */
export async function requireStaff() {
  const user = await requireAuth();
  requireNoPendingPasswordChange(user);
  const legacyStaff = user.role === "ADMIN" || user.role === "LAWYER";
  const newSystemStaff =
    Boolean(user.jobRoleName) && !NON_STAFF_JOB_ROLES.has(user.jobRoleName!);
  if (!legacyStaff && !newSystemStaff) {
    throw new AuthError("Acesso restrito à equipe interna", 403);
  }
  return user;
}

/* ---------- Sistema de permissões granulares (RBAC) ---------- */

/** Checagem não-lançante — útil para decidir filtro de escopo em vez de
 * bloquear a rota inteira. Só o RBAC do vínculo NO ESCRITÓRIO informado (sem
 * o atalho de ADMIN; quem chama decide sobre ele com `user.role`). */
export async function hasPermission(
  userId: number,
  tenantId: string | null,
  resource: string,
  action: PermissionAction,
): Promise<{ allowed: boolean; scope: string | null }> {
  const permissions = await getEffectivePermissions(userId, tenantId);
  const grant = can(permissions, resource, action);
  return { allowed: Boolean(grant), scope: grant?.scope ?? null };
}

/**
 * Guard granular (Épico 40) — equivalente ao `@RequirePermission(...)` do
 * NestJS que o prompt sugere, adaptado a Route Handlers: chamar no topo do
 * handler, igual a `requireAdmin()`/`requireStaff()`. Retorna também o
 * escopo efetivo, para quem chamou aplicar o filtro de dados certo (Épico
 * 41 — nunca busca tudo pra esconder depois no frontend).
 */
export async function requirePermission(
  resource: string,
  action: PermissionAction,
): Promise<{ user: CurrentUser; scope: PermissionScope }> {
  const user = await requireAuth();
  return { user, scope: await authorizeInTenant(user, resource, action) };
}

/**
 * PR 1B — decisão de RBAC de `user` no escritório ATIVO dele
 * (`user.tenantId`). Sem escritório resolvido → negado (nunca cai para
 * permissão global). `ADMIN` vale só porque `user.role` já é o papel do
 * vínculo daquele escritório (ou o da sessão de suporte, somente leitura).
 */
export async function authorizeInTenant(
  user: CurrentUser,
  resource: string,
  action: PermissionAction,
): Promise<PermissionScope> {
  requireNoPendingPasswordChange(user);
  // Modo suporte (Feature-030): somente leitura, para qualquer papel.
  if (action !== "VIEW" && (await getSupportContext())) {
    throw new AuthError("Modo suporte: somente leitura.", 403);
  }
  const denied = new AuthError(
    `Acesso negado: sem permissão para ${resource}:${action.toLowerCase()}`,
    403,
  );
  if (!user.tenantId) throw denied;
  if (user.role === "ADMIN") return "ALL";

  const permissions = await getEffectivePermissions(user.id, user.tenantId);
  const grant = can(permissions, resource, action);
  if (!grant) throw denied;
  return grant.scope;
}

/**
 * Segurança contra escalada de privilégio (Épico 50): um usuário só pode
 * conceder a outro uma permissão que ELE MESMO possui (ou ser ADMIN). Usar
 * antes de salvar overrides/atribuir cargo na tela de edição de usuário.
 */
export async function assertCanGrant(
  granter: Pick<CurrentUser, "id" | "role" | "tenantId">,
  tenantId: string,
  resource: string,
  action: PermissionAction,
): Promise<void> {
  assertGranterInTenant(granter, tenantId);
  if (granter.role === "ADMIN") return;
  const { allowed } = await hasPermission(
    granter.id,
    tenantId,
    resource,
    action,
  );
  if (!allowed) {
    throw new AuthError(
      `Você não pode conceder ${resource}:${action.toLowerCase()} sem possuir essa permissão.`,
      403,
    );
  }
}

/**
 * Mesma checagem de `assertCanGrant`, mas para VÁRIAS permissões de uma vez
 * — busca o conjunto efetivo do granter UMA ÚNICA VEZ (não uma ida ao banco
 * por item do array). `assertCanGrant` chamado num loop, um grant por vez,
 * refazia `getEffectivePermissions()` (2 queries) a cada iteração — inofensivo
 * com poucas permissões, mas o botão "selecionar todas" do
 * `PermissionMatrix` manda ~100 grants de uma vez, virando até ~200 idas
 * sequenciais ao banco na MESMA requisição (lento o bastante pra parecer que
 * salvar "trava"/não responde). Usar nos 4 route handlers que salvam
 * permissões de Cargo/Usuário (POST/PUT de `cargos` e `usuarios`) no lugar
 * do loop com `assertCanGrant`.
 */
export async function assertCanGrantAll(
  granter: Pick<CurrentUser, "id" | "role" | "tenantId">,
  tenantId: string,
  grants: Array<{ resource: string; action: PermissionAction }>,
): Promise<void> {
  assertGranterInTenant(granter, tenantId);
  if (granter.role === "ADMIN" || grants.length === 0) return;
  const permissions = await getEffectivePermissions(granter.id, tenantId);
  for (const grant of grants) {
    if (!can(permissions, grant.resource, grant.action)) {
      throw new AuthError(
        `Você não pode conceder ${grant.resource}:${grant.action.toLowerCase()} sem possuir essa permissão.`,
        403,
      );
    }
  }
}

/** PR 1B: quem concede só concede no escritório em que o papel dele vale. */
function assertGranterInTenant(
  granter: Pick<CurrentUser, "tenantId">,
  tenantId: string,
): void {
  if (granter.tenantId !== tenantId) {
    throw new AuthError("Acesso negado neste escritório.", 403);
  }
}

/** Impede o sistema de ficar sem ninguém que gerencie usuários/permissões
 * (Épico 07/51 — generalizado de "último ADMIN" para "último com
 * users:manage", correto também com cargos customizados). */
export async function assertNotLastUsersManager(
  targetUserId: number,
  tenantId: string,
): Promise<void> {
  const remaining = await countActiveUsersManagers(tenantId, targetUserId);
  if (remaining < 1) {
    throw new AuthError(
      "Não é possível remover o último usuário com permissão de gerenciar usuários.",
      400,
    );
  }
}

export { hasAnyPermissionExcept };

/**
 * Importação em massa (Configurações — Importação e exportação de dados):
 * restrita a ADMIN, como o resto da página de Configurações. Isolada numa
 * função nomeada (em vez de `requirePermission("data_import_export",
 * "IMPORT")` direto nas rotas) para manter o mesmo padrão de
 * `requireProfitabilityAccess` — trocar a regra aqui afeta todo mundo de uma
 * vez, sem editar rota por rota.
 */
export async function requireImportAccess() {
  return requireAdmin();
}

/** Exportação: mesmo grupo que já acessa Clientes/Processos/Acordos
 * (equipe interna via `requireStaff`, ampliado — ver acima). */
export async function requireExportAccess() {
  return requireStaff();
}

/**
 * Rentabilidade (lucro, margem, CAC, LTV, investimento em marketing): mais
 * sensível que o operacional de Financeiro. Historicamente restrita a ADMIN;
 * afrouxada no Épico 12 para também aceitar `profitability:VIEW` do RBAC —
 * hoje só os templates de Advogado e Financeiro concedem essa permissão (nem
 * Secretaria nem Estagiário), então a mudança prática é pontual, não uma
 * abertura geral para toda a equipe. ADMIN sempre passa, independente do
 * template do cargo.
 */
export async function requireProfitabilityAccess() {
  const user = await requireAuth();
  requireNoPendingPasswordChange(user);
  if (!user.tenantId) {
    throw new AuthError(
      "Acesso restrito a administradores ou a quem tenha a permissão de Rentabilidade",
      403,
    );
  }
  if (user.role === "ADMIN") return user;
  const { allowed } = await hasPermission(
    user.id,
    user.tenantId,
    "profitability",
    "VIEW",
  );
  if (!allowed) {
    throw new AuthError(
      "Acesso restrito a administradores ou a quem tenha a permissão de Rentabilidade",
      403,
    );
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

// PR 1C: a autenticação por header `Authorization: Bearer <JWT de sessão>`
// (`getTokenFromRequest`/`authenticateRequest`) foi removida. Não tinha
// chamador e validava só a assinatura: sem revogação de sessão, sem vínculo
// do escritório e sem troca de senha pendente. A sessão é só o cookie
// (`getCurrentUser`). A LeadForge chama o LegisPro com `x-platform-secret`.
