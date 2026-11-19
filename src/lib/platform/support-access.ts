/**
 * Quem uma sessão de suporte aceita (Feature-030, estendida na 047.5).
 *
 * A linha `SupportEntry` é a fonte de verdade — o JWT só aponta para ela:
 * - precisa existir, não ter vencido, ser do escritório da sessão e do MESMO
 *   usuário da sessão;
 * - `SUPPORT`: só usuário da allowlist de plataforma (Master da LeadForge);
 * - `DEMO`: só o visitante da demonstração, e só no escritório configurado em
 *   `LEGISPRO_DEMO_TENANT_SLUG` (trocar a variável encerra as sessões).
 *
 * A escrita continua recusada pela marca `lp_support` (middleware) e por
 * `requirePermission`, nos dois tipos.
 */
import { prisma } from "@/lib/prisma";
import { isPlatformAdmin } from "./admins";
import { demoTenantSlug, demoViewerEmail } from "./demo-config";
import type { SupportClaim } from "./support-session";

export async function supportSessionAllows(
  userId: number,
  claim: SupportClaim,
  now: Date = new Date(),
): Promise<boolean> {
  const entry = await prisma.supportEntry.findUnique({
    where: { id: claim.entryId },
    select: {
      kind: true,
      userId: true,
      tenantId: true,
      expiresAt: true,
      tenant: { select: { slug: true } },
      user: { select: { email: true } },
    },
  });
  if (
    !entry ||
    entry.expiresAt.getTime() <= now.getTime() ||
    entry.tenantId !== claim.tenantId ||
    entry.userId !== userId
  ) {
    return false;
  }
  if (entry.kind === "DEMO") {
    const slug = demoTenantSlug();
    return (
      !!slug &&
      entry.tenant.slug === slug &&
      entry.user.email.toLowerCase() === demoViewerEmail(slug)
    );
  }
  return entry.kind === "SUPPORT" && isPlatformAdmin(userId);
}
