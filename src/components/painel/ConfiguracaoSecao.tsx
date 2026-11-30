"use client";

import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";
import SijSettingsCard from "@/components/painel/publicacoes/SijSettingsCard";
import OabsMonitoradasCard from "@/components/painel/OabsMonitoradasCard";
import PipelineSettings from "@/components/painel/acoes/PipelineSettings";
import StageSettings from "@/components/painel/acoes/StageSettings";
import {
  GoogleCard,
  MetaAdsCard,
  OptionList,
  TagSettings,
} from "@/components/painel/ConfiguracoesPaineis";
import { OPTION_SLUGS } from "@/lib/config/settings-items";
import DashboardPreferencesForm from "@/components/painel/DashboardPreferencesForm";

function Editor({ slug }: { slug: string }) {
  const optionKind = OPTION_SLUGS[slug];
  if (optionKind) return <OptionList kind={optionKind} />;
  switch (slug) {
    case "tags":
      return <TagSettings />;
    case "etapas-acoes":
      return <StageSettings />;
    case "fluxos-por-area":
      return <PipelineSettings />;
    case "publicacoes":
      return <OabsMonitoradasCard />;
    case "sij":
      return <SijSettingsCard />;
    case "google-agenda":
      return <GoogleCard />;
    case "painel-inicial":
      return <DashboardPreferencesForm />;
    case "meta-ads":
      return <MetaAdsCard />;
    default:
      return null;
  }
}

/** Página de um assunto de Configurações: voltar para a grade + o editor. */
export default function ConfiguracaoSecao({
  slug,
  titulo,
}: {
  slug: string;
  titulo: string;
}) {
  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">{titulo}</h1>
      </header>
      <Editor slug={slug} />
    </div>
  );
}
