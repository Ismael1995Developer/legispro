/**
 * Consome o token de DEMONSTRAÇÃO de um afiliado da LeadForge (Feature-047.5).
 *
 * Mesmo token da entrada de suporte (HMAC `LEGISPRO_PLATFORM_SECRET`, até
 * 120 s, uso único pelo `jti`), com `purpose: "demo"`. Ordem: demonstração
 * configurada → assinatura e validade → finalidade `demo` → escritório de
 * demonstração (e nenhum outro) → visitante da demonstração ativo → uso único.
 *
 * Quem entrou fica na trilha: `SupportEntry.kind = DEMO` e, em `masterEmail`,
 * o identificador do afiliado que a LeadForge assinou (`afiliado:<código>`).
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { demoTenantSlug, demoViewerEmail } from "./demo-config";
import { verifySupportToken } from "./support-token";

/** Mesma duração da sessão de suporte. */
const DEMO_SESSION_MS = 60 * 60 * 1000;

export type DemoEntryResult =
  | {
      ok: true;
      user: { id: number; email: string; role: string };
      tenantId: string;
      entryId: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 404 | 409 | 503;
      error:
        | "DEMO_DISABLED"
        | "INVALID_TOKEN"
        | "NOT_DEMO_TENANT"
        | "TENANT_NOT_FOUND"
        | "DEMO_USER_NOT_FOUND"
        | "TOKEN_ALREADY_USED";
    };

export async function consumeDemoToken(
  token: string,
  secret: string,
  now: Date = new Date(),
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<DemoEntryResult> {
  const slug = demoTenantSlug(env);
  if (!slug) return { ok: false, status: 503, error: "DEMO_DISABLED" };

  const check = verifySupportToken(token, secret, now.getTime());
  if (!check.ok || check.payload.purpose !== "demo") {
    return { ok: false, status: 401, error: "INVALID_TOKEN" };
  }
  const { payload } = check;
  if (payload.tenantSlug !== slug) {
    return { ok: false, status: 403, error: "NOT_DEMO_TENANT" };
  }

  const tenant = await prisma.tenant.findFirst({
    where: { slug, status: "ACTIVE" },
    select: { id: true },
  });
  if (!tenant) return { ok: false, status: 404, error: "TENANT_NOT_FOUND" };

  const user = await prisma.user.findFirst({
    where: {
      email: demoViewerEmail(slug),
      status: "ACTIVE",
      ...HUMAN_ONLY,
    },
    select: { id: true, email: true, role: true },
  });
  if (!user) return { ok: false, status: 404, error: "DEMO_USER_NOT_FOUND" };

  try {
    const entry = await prisma.supportEntry.create({
      data: {
        jti: payload.jti,
        kind: "DEMO",
        tenantId: tenant.id,
        userId: user.id,
        masterEmail: payload.masterEmail,
        expiresAt: new Date(now.getTime() + DEMO_SESSION_MS),
      },
      select: { id: true },
    });
    return { ok: true, user, tenantId: tenant.id, entryId: entry.id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { ok: false, status: 409, error: "TOKEN_ALREADY_USED" };
    }
    throw error;
  }
}
