"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import SijSettingsCard from "@/components/painel/publicacoes/SijSettingsCard";
import PipelineSettings from "@/components/painel/acoes/PipelineSettings";
import {
  ActionStageSettings,
  DjenCard,
  GoogleCard,
  MetaAdsCard,
  OptionList,
  TagSettings,
} from "@/components/painel/ConfiguracoesPaineis";
import { OPTION_SLUGS } from "@/lib/config/settings-items";

function Editor({ slug }: { slug: string }) {
  const optionKind = OPTION_SLUGS[slug];
  if (optionKind) return <OptionList kind={optionKind} />;
  switch (slug) {
    case "tags":
      return <TagSettings />;
    case "etapas-acoes":
      return <ActionStageSettings />;
    case "fluxos-por-area":
      return <PipelineSettings />;
    case "publicacoes":
      return <DjenCard />;
    case "sij":
      return <SijSettingsCard />;
    case "google-agenda":
      return <GoogleCard />;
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
        <Link
          href="/painel/configuracoes"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Configurações
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">{titulo}</h1>
      </header>
      <Editor slug={slug} />
    </div>
  );
}
