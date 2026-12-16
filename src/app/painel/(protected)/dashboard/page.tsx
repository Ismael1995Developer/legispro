import DashboardHome from "@/components/painel/DashboardHome";
import TrialEndNotice from "@/components/painel/TrialEndNotice";
import BirthDatePromptDialog from "@/components/painel/BirthDatePromptDialog";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveTenantContext } from "@/lib/tenant/context";

export const dynamic = "force-dynamic";

/** Feature-074: fim do teste, só para o titular. Falha de leitura = sem aviso. */
async function ownerTrialEnd(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
): Promise<Date | null> {
  try {
    const tenant = await resolveTenantContext(user);
    if (tenant.membershipRole !== "owner") return null;
    const row = await prisma.tenant.findUnique({
      where: { id: tenant.tenantId },
      select: { trialEndsAt: true },
    });
    return row?.trialEndsAt ?? null;
  } catch {
    return null;
  }
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const userName = user?.name?.trim().split(/\s+/)[0] ?? "";
  // Modo suporte (sem vínculo) nunca vê o aviso do titular.
  const trialEndsAt =
    user && user.membershipId ? await ownerTrialEnd(user) : null;
  return (
    <>
      <TrialEndNotice endsAt={trialEndsAt} now={new Date()} />
      <DashboardHome userName={userName} />
      {/* Feature-074: lembrete opcional; o servidor decide se é hora. Nunca
          no modo suporte. */}
      {user?.membershipId && user.kind === "HUMAN" ? (
        <BirthDatePromptDialog />
      ) : null}
    </>
  );
}
