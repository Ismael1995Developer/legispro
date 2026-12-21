/**
 * Feature-077: quem pode ver o popup dos dados cadastrais. Só o TITULAR do
 * escritório (`membershipRole === "owner"`), pessoa (não agente), fora do
 * modo suporte, com o escritório fora do somente leitura e o teste grátis nas
 * últimas 48 h. Falha de leitura = não elegível (nunca abre por engano).
 */
import { getSupportContext, type CurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveTenantContext } from "@/lib/tenant/context";
import { inRegistrationPromptWindow } from "./registration-prompt";

export async function registrationPromptTenant(
  user: CurrentUser,
  now: Date,
): Promise<{ tenantId: string; tenantSlug: string } | null> {
  if (!user.membershipId || user.kind !== "HUMAN") return null;
  try {
    if (await getSupportContext()) return null;
    const tenant = await resolveTenantContext(user);
    if (tenant.membershipRole !== "owner" || tenant.readOnly) return null;
    const row = await prisma.tenant.findUnique({
      where: { id: tenant.tenantId },
      select: { trialEndsAt: true },
    });
    if (!inRegistrationPromptWindow(row?.trialEndsAt, now)) return null;
    return { tenantId: tenant.tenantId, tenantSlug: tenant.tenantSlug };
  } catch {
    return null;
  }
}
