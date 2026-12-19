import { isAgentKind } from "@/lib/permissions/agent-policy";
import {
  BLOCK_CODE,
  BLOCK_MESSAGE,
  accessBlockForUser,
} from "@/lib/platform/access-block";
import { leadforgePlanoUrl } from "@/lib/ia/plano-route";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  STAY_LOGGED_IN_MAX_AGE,
  SUPPORT_FLAG_COOKIE,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import {
  clearLoginFailures,
  isLoginKeyLocked,
  loginLockKey,
  registerLoginFailure,
} from "@/lib/auth/login-lock";
import {
  RESET_CODE_TTL_MS,
  confirmLoginUnlock,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import { sendTemplatedEmail } from "@/lib/email/send-template";
import { LoginUnlockCodeEmail } from "@/lib/email/templates/login-unlock-code";
import {
  resolveTenantContext,
  setActiveTenantCookie,
} from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// BUG-007: login não tinha nenhuma limitação — brute force/credential
// stuffing eram viáveis sem restrição. Duas chaves, mesma janela de 10min
// já usada em contato/agendamento: por IP (mais tolerante — cobre NAT/
// escritório compartilhado, inclusive um turno de 100 pessoas) e por conta
// tentada (mais rígido — é o alvo direto de um ataque de força bruta contra
// um único e-mail).
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_PER_IP = 120;
const LOGIN_MAX_PER_ACCOUNT = 5;

/** Feature-031.6/031.7 — e-mail inexistente (ou conta bloqueada) respondia 401
 * sem rodar o bcrypt, e a diferença de tempo (~100 ms) revelava quais e-mails
 * têm conta. Roda a mesma comparação contra um hash descartável, de custo
 * igual ao dos reais, para as duas respostas demorarem o mesmo. */
let dummyHash: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
  return dummyHash;
}

// SEC-005: mensagens fixas — não variam com a existência da conta nem com o
// sucesso do envio do e-mail.
const LOCKED_MESSAGE =
  "Por segurança, o login foi bloqueado depois de 3 tentativas. Digite o código que enviamos para o e-mail da conta, junto com a senha. Se não chegar em alguns minutos, peça outro código ou use “Esqueci minha senha”.";
const RESENT_MESSAGE =
  "Se o e-mail estiver cadastrado, enviamos um novo código.";
const WRONG_CODE_MESSAGE =
  "Código incorreto ou vencido. Confira o e-mail ou peça outro código.";

function lockedResponse(error = LOCKED_MESSAGE) {
  return NextResponse.json({ error, locked: true }, { status: 401 });
}

/** Manda o código de 6 dígitos. Não troca a senha. Falha de e-mail não desfaz o bloqueio. */
async function sendUnlockCode(email: string): Promise<boolean> {
  const issued = await requestPasswordReset(prisma, email);
  if (!issued.delivered || !issued.code) return false;
  const result = await sendTemplatedEmail({
    to: issued.email,
    subject: "Código para liberar o login do LegisPro",
    template: LoginUnlockCodeEmail({
      recipientName: issued.name,
      code: issued.code,
      validMinutes: Math.round(RESET_CODE_TTL_MS / 60_000),
    }),
  });
  return result.sent;
}

type LoginBody = {
  email?: unknown;
  password?: unknown;
  stayLoggedIn?: unknown;
  unlockCode?: unknown;
  resendCode?: unknown;
  /** Campo invisível do formulário. Pessoa não preenche. */
  website?: unknown;
  turnstileToken?: unknown;
};

async function readLoginBody(req: NextRequest): Promise<LoginBody> {
  const contentType = req.headers.get("content-type") ?? "";
  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    const form = await req.formData();
    return {
      email: form.get("email"),
      password: form.get("password"),
      stayLoggedIn: form.get("stayLoggedIn") === "1",
      unlockCode: form.get("unlockCode"),
      website: form.get("website"),
      turnstileToken: form.get("cf-turnstile-response"),
    };
  }
  return ((await req.json().catch(() => undefined)) ?? {}) as LoginBody;
}

function loginRedirect(req: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, req.nextUrl.origin), 303);
}

export async function POST(req: NextRequest) {
  const formPost = (req.headers.get("content-type") ?? "").includes("form");
  try {
    const body = await readLoginBody(req);
    const { email, password } = body;
    const website = typeof body.website === "string" ? body.website.trim() : "";
    if (website) {
      await verifyPassword(String(password ?? "x"), await getDummyHash());
      if (formPost) return loginRedirect(req, "/painel/login?erro=credenciais");
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }
    const turnstile = await verifyTurnstile(
      typeof body.turnstileToken === "string" ? body.turnstileToken : undefined,
      getClientIp(req),
    );
    if (!turnstile.success) {
      if (formPost) return loginRedirect(req, "/painel/login?erro=humano");
      return NextResponse.json(
        { error: "Confirme que você é uma pessoa antes de entrar." },
        { status: 400 },
      );
    }
    if (!email || !password) {
      if (formPost) return loginRedirect(req, "/painel/login?erro=credenciais");
      return NextResponse.json(
        { error: "Informe e-mail e senha." },
        { status: 400 },
      );
    }
    const stayLoggedIn = body.stayLoggedIn === true;
    const unlockCode =
      typeof body.unlockCode === "string" ? body.unlockCode.trim() : "";

    const normalizedEmail = String(email).trim().toLowerCase();
    const ip = getClientIp(req);
    // Nunca revela QUAL limite estourou (IP ou conta) — a resposta genérica
    // evita usar o rate limit como oráculo para enumerar contas existentes.
    if (
      isRateLimited(`login:ip:${ip}`, LOGIN_WINDOW_MS, LOGIN_MAX_PER_IP) ||
      isRateLimited(
        `login:email:${normalizedEmail}`,
        LOGIN_WINDOW_MS,
        LOGIN_MAX_PER_ACCOUNT,
      )
    ) {
      return NextResponse.json(
        { error: "Muitas tentativas. Tente novamente mais tarde." },
        { status: 429 },
      );
    }

    // SEC-005: trava por e-mail digitado + IP, exista a conta ou não. A
    // sequência de respostas é a MESMA nos dois casos (nada revela quem tem
    // conta), e errar a senha de um IP não trava o dono em outro IP.
    const lockKey = loginLockKey(normalizedEmail, ip);
    const lockedHere = isLoginKeyLocked(lockKey);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    // BUG-008: `active` (legado) fica false para status=INVITED, bloqueando
    // o primeiro login de quem acabou de ser convidado — mesma fonte de
    // verdade que `getCurrentUser()` (auth.ts) já usa: `status`, não o
    // booleano legado. INVITED precisa logar para cair no fluxo obrigatório
    // de troca de senha (BUG-009); só INACTIVE/SUSPENDED bloqueiam aqui.
    // Agente de IA nunca entra por login: mesma resposta e mesmo custo de uma
    // conta inexistente, e nenhum código por e-mail.
    const passwordHash = user?.passwordHash;
    const usable =
      user &&
      typeof passwordHash === "string" &&
      !isAgentKind(user.kind) &&
      user.status !== "INACTIVE" &&
      user.status !== "SUSPENDED";
    const ok = usable
      ? await verifyPassword(String(password), passwordHash)
      : (await verifyPassword(String(password), await getDummyHash()), false);

    if (!ok || !user) {
      const failure = registerLoginFailure(lockKey);
      if (failure.justLocked && usable && user) {
        // Sem `await`: o tempo de resposta não pode depender do SMTP nem de
        // a conta existir. Falha de envio não desfaz a trava (o dono pode
        // pedir outro código ou usar "Esqueci minha senha").
        void sendUnlockCode(user.email).catch(() => false);
      }
      if (failure.locked) {
        if (formPost) return loginRedirect(req, "/painel/login?erro=bloqueado");
        return lockedResponse();
      }
      if (formPost) return loginRedirect(req, "/painel/login?erro=credenciais");
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

    if (lockedHere) {
      if (body.resendCode === true && !unlockCode) {
        void sendUnlockCode(user.email).catch(() => false);
        return lockedResponse(RESENT_MESSAGE);
      }
      if (
        !unlockCode ||
        !(await confirmLoginUnlock(prisma, {
          email: user.email,
          code: unlockCode,
        }))
      ) {
        return lockedResponse(unlockCode ? WRONG_CODE_MESSAGE : LOCKED_MESSAGE);
      }
    }
    clearLoginFailures(lockKey);

    // Feature-048.6: a LeadForge decide o acesso do escritório (reembolso ou
    // contratação pendente). Só depois da senha correta: nada é revelado a quem
    // não prova ser da conta. Nenhuma sessão é aberta e nada é apagado.
    const block = await accessBlockForUser(prisma, user.id);
    if (block) {
      return NextResponse.json(
        {
          error: BLOCK_MESSAGE[block],
          code: BLOCK_CODE[block],
          planoUrl: leadforgePlanoUrl(),
        },
        { status: 403 },
      );
    }

    // Marca de suporte/demonstração não pode sobreviver ao login normal:
    // senão o middleware continua recusando toda escrita.
    const cookieStore = await cookies();
    cookieStore.delete(SUPPORT_FLAG_COOKIE);
    await setSessionCookie(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
      },
      {
        maxAgeSeconds: stayLoggedIn ? STAY_LOGGED_IN_MAX_AGE : null,
      },
    );

    // BUG-016: nunca era gravado — a tela de usuários sempre mostrava
    // "Nunca acessou" mesmo após logins reais. Falha aqui não deve
    // impedir o login (é só informativo).
    try {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          failedLoginCount: 0,
          loginLockedAt: null,
        },
      });
    } catch {
      // não bloqueia o login por falha nesse registro informativo
    }

    // Fase 1.2 — resolve e grava o tenant ativo quando possível (best-effort:
    // não pode bloquear login). Hoje (pré-migration em produção) não há
    // TenantMembership nenhuma lá — resolveTenantContext lança, e o login
    // segue normalmente sem cookie de tenant; rotas que ainda não migraram
    // para requireTenant()/requireTenantPermission() não dependem disso.
    try {
      const tenant = await resolveTenantContext(user.id);
      await setActiveTenantCookie(tenant.tenantId);
    } catch {
      // sem workspace resolvível ainda (ou múltiplos, sem seleção prévia) —
      // não bloqueia o login; ver TenantSelectionRequiredError em rotas
      // tenant-aware e POST /api/auth/switch-tenant.
    }

    if (formPost) return loginRedirect(req, "/painel");
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
