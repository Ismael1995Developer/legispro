import {
  BLOCK_CODE,
  BLOCK_MESSAGE,
  accessBlockForUser,
} from "@/lib/platform/access-block";
import { leadforgePlanoUrl } from "@/lib/ia/plano-route";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword, setSessionCookie } from "@/lib/auth";
import {
  resolveTenantContext,
  setActiveTenantCookie,
} from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// BUG-007: login não tinha nenhuma limitação — brute force/credential
// stuffing eram viáveis sem restrição. Duas chaves, mesma janela de 10min
// já usada em contato/agendamento: por IP (mais tolerante — cobre NAT/
// escritório compartilhado) e por conta tentada (mais rígido — é o alvo
// direto de um ataque de força bruta contra um único e-mail).
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_PER_IP = 20;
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

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json(
        { error: "Informe e-mail e senha." },
        { status: 400 },
      );
    }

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

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    // BUG-008: `active` (legado) fica false para status=INVITED, bloqueando
    // o primeiro login de quem acabou de ser convidado — mesma fonte de
    // verdade que `getCurrentUser()` (auth.ts) já usa: `status`, não o
    // booleano legado. INVITED precisa logar para cair no fluxo obrigatório
    // de troca de senha (BUG-009); só INACTIVE/SUSPENDED bloqueiam aqui.
    if (!user || user.status === "INACTIVE" || user.status === "SUSPENDED") {
      await verifyPassword(String(password), await getDummyHash());
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

    const ok = await verifyPassword(String(password), user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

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

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    // BUG-016: nunca era gravado — a tela de usuários sempre mostrava
    // "Nunca acessou" mesmo após logins reais. Falha aqui não deve
    // impedir o login (é só informativo).
    try {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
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
