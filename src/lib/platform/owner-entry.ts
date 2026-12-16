/**
 * Consome um token de entrada do titular (Feature-033.D2) e devolve quem entra.
 * Separado da rota para o teste de integração exercitar a regra sem HTTP.
 *
 * Ordem: assinatura e validade → escritório ativo → usuário (e-mail do token)
 * com conta utilizável E vínculo ATIVO de titular (`owner`) neste escritório
 * → uso único (`OwnerEntry.jti` único; repetir o token é recusado). O mesmo
 * usuário em OUTRO escritório não entra neste.
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyOwnerToken } from "./owner-token";

export type OwnerEntryResult =
  | {
      ok: true;
      user: {
        id: number;
        email: string;
        role: string;
        /** Feature-074: senha provisória da ponte ainda não trocada. */
        mustChangePassword: boolean;
      };
      tenantId: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 404 | 409;
      error:
        | "INVALID_TOKEN"
        | "TENANT_NOT_FOUND"
        | "NOT_OWNER"
        | "TOKEN_ALREADY_USED";
    };

export async function consumeOwnerToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<OwnerEntryResult> {
  const check = verifyOwnerToken(token, secret, now.getTime());
  if (!check.ok) return { ok: false, status: 401, error: "INVALID_TOKEN" };
  const { payload } = check;

  const tenant = await prisma.tenant.findFirst({
    where: { slug: payload.tenantSlug, status: "ACTIVE" },
    select: { id: true },
  });
  if (!tenant) return { ok: false, status: 404, error: "TENANT_NOT_FOUND" };

  // Mesma regra do login: só INACTIVE/SUSPENDED barram (INVITED entra, e cai no
  // fluxo de troca de senha do primeiro acesso).
  const user = await prisma.user.findFirst({
    where: {
      email: { equals: payload.userEmail, mode: "insensitive" },
      status: { in: ["ACTIVE", "INVITED"] },
      ...HUMAN_ONLY,
      tenantMemberships: {
        some: { tenantId: tenant.id, role: "owner", active: true },
      },
    },
    select: { id: true, email: true, role: true, mustChangePassword: true },
  });
  if (!user) return { ok: false, status: 403, error: "NOT_OWNER" };

  try {
    await prisma.ownerEntry.create({
      data: {
        jti: payload.jti,
        tenantId: tenant.id,
        userId: user.id,
        expiresAt: new Date(payload.exp * 1000),
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { ok: false, status: 409, error: "TOKEN_ALREADY_USED" };
    }
    throw error;
  }
  return { ok: true, user, tenantId: tenant.id };
}
