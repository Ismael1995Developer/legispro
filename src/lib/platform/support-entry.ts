/**
 * Consome um token de entrada de suporte (Feature-030) e devolve o que abrir.
 * Separado da rota para o teste de integração exercitar a regra sem HTTP.
 *
 * Ordem: assinatura e validade → Master da plataforma (e-mail do token, conta
 * ativa, na allowlist `PLATFORM_ADMIN_USER_IDS`) → escritório ativo → uso
 * único (`SupportEntry.jti` único; repetir o token é recusado).
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isPlatformAdmin } from "./admins";
import { verifySupportToken } from "./support-token";

export type SupportEntryResult =
  | {
      ok: true;
      user: { id: number; email: string; role: string };
      tenantId: string;
      entryId: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 404 | 409;
      error:
        | "INVALID_TOKEN"
        | "NOT_PLATFORM_MASTER"
        | "TENANT_NOT_FOUND"
        | "TOKEN_ALREADY_USED";
    };

export async function consumeSupportToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<SupportEntryResult> {
  const check = verifySupportToken(token, secret, now.getTime());
  // Token de demonstração (Feature-047.5) não abre suporte, nunca.
  if (!check.ok || check.payload.purpose !== undefined) {
    return { ok: false, status: 401, error: "INVALID_TOKEN" };
  }
  const { payload } = check;

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: payload.masterEmail, mode: "insensitive" },
      status: "ACTIVE",
      ...HUMAN_ONLY,
    },
    select: { id: true, email: true, role: true },
  });
  if (!user || !isPlatformAdmin(user.id)) {
    return { ok: false, status: 403, error: "NOT_PLATFORM_MASTER" };
  }
  const tenant = await prisma.tenant.findFirst({
    where: { slug: payload.tenantSlug, status: "ACTIVE" },
    select: { id: true },
  });
  if (!tenant) return { ok: false, status: 404, error: "TENANT_NOT_FOUND" };

  try {
    const entry = await prisma.supportEntry.create({
      data: {
        jti: payload.jti,
        kind: "SUPPORT",
        tenantId: tenant.id,
        userId: user.id,
        masterEmail: user.email,
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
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
