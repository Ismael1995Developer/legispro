import { redirect } from "next/navigation";
import { getCurrentUser, getSupportContext } from "@/lib/auth";
import SupportBanner from "@/components/painel/SupportBanner";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import { cookies } from "next/headers";
import { resolveTenantContext } from "@/lib/tenant/context";
import { RESOURCE_MODULE } from "@/lib/modules/catalog";
import { isResourceEnabled } from "@/lib/modules/entitlements";
import PanelShell from "@/components/painel/PanelShell";
import PresencePulse from "@/components/painel/PresencePulse";
import GuideProvider from "@/components/guia/GuideProvider";
import { EscopoAdiamentoProvider } from "@/components/painel/onboarding/EscopoAdiamento";
import type { EscopoAdiamento } from "@/lib/onboarding/adiamento";
import RegistrationDataPromptDialog from "@/components/painel/RegistrationDataPromptDialog";
import { REGISTRATION_PROMPT_COOKIE } from "@/lib/platform/registration-prompt";
import { registrationPromptTenant } from "@/lib/platform/registration-prompt-eligibility";

export const dynamic = "force-dynamic";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/painel/login");
  }
  // Cargo "Cliente" é papel externo (Épico 13) — sem portal ainda, não deve
  // enxergar o painel administrativo. Antes da UI de Cargos (Rodada 3) não
  // havia como atribuir esse cargo a um usuário real; agora há, então este
  // guard passa a ser alcançável de verdade.
  if (user.jobRoleName === "Cliente") {
    redirect("/");
  }
  // BUG-009: enquanto a senha temporária/de reset não for trocada, nenhuma
  // tela do painel é alcançável — só `/painel/trocar-senha` (rota irmã,
  // fora deste grupo, para não entrar em loop com este redirect).
  if (user.mustChangePassword) {
    redirect("/painel/trocar-senha");
  }
  // Feature-049 (ECA Digital): conta anterior à regra informa data de
  // nascimento e declara maioridade antes de usar o painel.
  if (user.adultPending) {
    redirect("/painel/completar-cadastro");
  }
  const cookieStore = await cookies();
  const initialSidebarCollapsed =
    cookieStore.get("panel_sidebar_collapsed")?.value === "true";
  const permissions = Array.from(
    (await getEffectivePermissions(user.id, user.tenantId)).keys(),
  );

  // Plano do tenant: recursos de módulos não contratados somem do menu. Sem
  // tenant resolvido (ex.: >1 workspace sem seleção) não limita aqui — as
  // rotas continuam checando o módulo no servidor.
  let disabledResources: string[] = [];
  let supportTenantName: string | null = null;
  let supportMode: "support" | "demo" = "support";
  // "Continuar depois" do onboarding fica gravado por usuário e escritório.
  let onboardingScope: EscopoAdiamento | null = null;
  try {
    const tenant = await resolveTenantContext(user);
    onboardingScope = { userId: String(user.id), tenantId: tenant.tenantId };
    const support = await getSupportContext();
    if (support) {
      supportTenantName = tenant.tenantName;
      if (support.demo) supportMode = "demo";
    }
    disabledResources = Object.keys(RESOURCE_MODULE).filter(
      (resource) => !isResourceEnabled(tenant.modules, resource),
    );
  } catch {
    disabledResources = [];
  }

  // Feature-077: dados cadastrais do titular do teste pelo Google, nas
  // últimas 48 h do teste. Aqui só a conta local (titular, fora do suporte,
  // janela do teste, sem "Preencher depois"); a LeadForge decide se falta
  // algo quando o componente pergunta. Sem consulta à ponte no layout.
  const registrationPrompt =
    !supportTenantName &&
    !cookieStore.get(REGISTRATION_PROMPT_COOKIE)?.value &&
    (await registrationPromptTenant(user, new Date())) !== null;

  return (
    <EscopoAdiamentoProvider value={onboardingScope}>
      <PanelShell
        user={{
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar ?? null,
        }}
        permissions={permissions}
        disabledResources={disabledResources}
        initialSidebarCollapsed={initialSidebarCollapsed}
      >
        <PresencePulse />
        {registrationPrompt ? <RegistrationDataPromptDialog /> : null}
        {supportTenantName ? (
          <SupportBanner tenantName={supportTenantName} mode={supportMode} />
        ) : null}
        {/* Guia Inteligente: em suporte/demonstração (somente leitura) o
            balão não abre sozinho e nada é gravado; a ajuda manual segue. */}
        {supportTenantName ? (
          children
        ) : (
          <GuideProvider>{children}</GuideProvider>
        )}
      </PanelShell>
    </EscopoAdiamentoProvider>
  );
}
