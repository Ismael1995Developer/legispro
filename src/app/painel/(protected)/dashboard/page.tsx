import DashboardHome from "@/components/painel/DashboardHome";
import TrialEndNotice from "@/components/painel/TrialEndNotice";
import BirthDatePromptDialog from "@/components/painel/BirthDatePromptDialog";
import AnalisarPublicacaoCard from "@/components/painel/publicacoes/AnalisarPublicacaoCard";
import { getCurrentUser } from "@/lib/auth";
import { getDjenOabs } from "@/lib/djen/client";
import { prisma } from "@/lib/prisma";
import {
  requireTenantPermission,
  resolveTenantContext,
} from "@/lib/tenant/context";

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

/**
 * Feature-074.7: "Consultar minhas publicações" só com fonte habilitada e
 * permissão de ver processos. Sem OAB cadastrada, só o administrador é
 * levado a informar OAB e UF (único lugar em que elas são pedidas).
 */
async function publicationConsult(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
): Promise<{ href: string | null; hint: string | null }> {
  try {
    const { tenant } = await requireTenantPermission("processes", "VIEW");
    const [djen, sij] = await Promise.all([
      getDjenOabs(tenant.tenantId),
      prisma.monitoredOab.count({
        where: { tenantId: tenant.tenantId, sijStatus: "ACTIVE" },
      }),
    ]);
    if (djen.oabs.length > 0 || sij > 0) {
      return { href: "/painel/atualizacoes", hint: null };
    }
    if (user.role === "ADMIN") {
      return {
        href: "/painel/configuracoes/publicacoes",
        hint: "Para consultar, informe a OAB e a UF do escritório. O exemplo fictício não precisa disso.",
      };
    }
  } catch {
    // Sem permissão ou módulo: só o exemplo e o texto informado.
  }
  return { href: null, hint: null };
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const userName = user?.name?.trim().split(/\s+/)[0] ?? "";
  // Modo suporte (sem vínculo) nunca vê o aviso do titular.
  const trialEndsAt =
    user && user.membershipId ? await ownerTrialEnd(user) : null;
  const consult =
    user && user.membershipId ? await publicationConsult(user) : null;
  return (
    <>
      <TrialEndNotice endsAt={trialEndsAt} now={new Date()} />
      {consult && (
        <AnalisarPublicacaoCard
          consultHref={consult.href}
          consultHint={consult.hint}
        />
      )}
      <DashboardHome userName={userName} />
      {/* Feature-074: lembrete opcional; o servidor decide se é hora. Nunca
          no modo suporte. */}
      {user?.membershipId && user.kind === "HUMAN" ? (
        <BirthDatePromptDialog />
      ) : null}
    </>
  );
}
