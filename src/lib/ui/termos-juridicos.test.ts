/**
 * Etapa 2 (A) — nomenclatura jurídica nas telas do cliente.
 *
 * "DJEN" e "SIJ" são nomes de fonte/fornecedor: continuam no backend, nas
 * integrações, na auditoria e na Gestão SaaS, mas não como texto das telas do
 * escritório. A única exceção é a citação da fonte oficial para conferência
 * jurídica (`FONTE_PUBLICACOES_JUDICIAIS`).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  FONTE_PUBLICACOES_JUDICIAIS,
  SITUACAO_MONITORAMENTO,
  TERMOS,
  mensagemFalhaMonitoramento,
} from "./termos-juridicos";
import { MODULE_LABELS } from "@/lib/modules/catalog";
import {
  MARKETPLACE_MODULES,
  SETTINGS_ITEMS,
} from "@/lib/config/settings-items";
import OabsMonitoradasCard from "@/components/painel/OabsMonitoradasCard";
import AtualizacoesProcessuais from "@/components/painel/AtualizacoesProcessuais";
import SijForaDoPlano from "@/components/painel/publicacoes/SijForaDoPlano";

const ROOT = path.resolve(__dirname, "../../..");

/** Telas do cliente revisadas na Etapa 2. */
const CLIENT_FILES = [
  "src/components/painel/OabsMonitoradasCard.tsx",
  "src/components/painel/AtualizacoesProcessuais.tsx",
  "src/components/painel/EscritorioInicial.tsx",
  "src/components/painel/acoes/ActionKanbanCard.tsx",
  "src/components/painel/dashboard/PublicacoesAccordion.tsx",
  "src/components/painel/publicacoes/CaixaPublicacoes.tsx",
  "src/components/painel/publicacoes/ProcessoPublicacoes.tsx",
  "src/components/painel/publicacoes/SijForaDoPlano.tsx",
  "src/components/painel/publicacoes/AvisoConteudoRestrito.tsx",
  "src/components/painel/publicacoes/SijSettingsCard.tsx",
  "src/components/painel/publicacoes/monitoramento/VisaoGeral.tsx",
  "src/components/painel/publicacoes/monitoramento/RegrasAutomacao.tsx",
  "src/components/painel/publicacoes/monitoramento/Historico.tsx",
  "src/components/painel/publicacoes/monitoramento/model.ts",
  "src/components/painel/publicacoes/monitoramento/Simulacao.tsx",
  "src/components/painel/publicacoes/monitoramento/ForaDoPlano.tsx",
  "src/components/painel/onboarding/MonitoramentoPendenteAviso.tsx",
  "src/app/painel/(protected)/atualizacoes/page.tsx",
  // Etapa 3A: cadastro de processo pelo CNJ.
  "src/components/painel/ProcessoForm.tsx",
  "src/components/painel/ProcessoDetail.tsx",
  "src/components/painel/processos/ConsultaCnjPainel.tsx",
  // Etapa 3B (A4): processos identificados.
  "src/components/painel/publicacoes/ProcessosIdentificados.tsx",
];

/** Remove comentários; identificadores (`SIJ_LABEL`, `sijStatus`) não casam
 * com a busca por palavra inteira em maiúsculas. */
function visibleSource(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
}

const TECH = /\b(DJEN|SIJ)\b/;

describe("nomenclatura jurídica nas telas do cliente", () => {
  it.each(CLIENT_FILES)("%s não mostra DJEN/SIJ como texto", (file) => {
    const offending = visibleSource(file)
      .split("\n")
      .filter((line) => TECH.test(line));
    expect(offending).toEqual([]);
  });

  it("o glossário diferencia publicações (plano) e monitoramento (contratado)", () => {
    expect(TERMOS.publicacoes).toBe("Publicações judiciais");
    expect(TERMOS.monitoramento).toBe("Monitoramento jurídico");
    expect(TERMOS.atualizacaoMonitoramento).toBe(
      "Atualização do monitoramento",
    );
    expect(TERMOS.informacoesProcessuais).toBe("Informações processuais");
    expect(TERMOS.consultandoPublicacoes).toMatch(
      /^Consultando publicações judiciais/,
    );
    for (const value of Object.values(TERMOS)) expect(value).not.toMatch(TECH);
  });

  it("a fonte original continua disponível para conferência jurídica", () => {
    expect(FONTE_PUBLICACOES_JUDICIAIS).toContain(
      "Diário de Justiça Eletrônico Nacional",
    );
    const html = renderToStaticMarkup(createElement(AtualizacoesProcessuais));
    expect(html).toContain("Diário de Justiça Eletrônico Nacional");
    expect(html).toContain("Consultando publicações judiciais");
  });

  it("só a situação ACTIVE promete 'monitorada'", () => {
    const monitorada = Object.entries(SITUACAO_MONITORAMENTO).filter(
      ([, label]) => /monitorada/i.test(label),
    );
    expect(monitorada.map(([status]) => status)).toEqual(["ACTIVE"]);
    for (const label of Object.values(SITUACAO_MONITORAMENTO)) {
      expect(label).not.toMatch(TECH);
    }
  });

  it("falhas do fornecedor viram mensagens simples, sem nome técnico", () => {
    for (const code of ["AUTH", "BAD_REQUEST", "RATE_LIMIT", "UPSTREAM", "X"]) {
      const text = mensagemFalhaMonitoramento(code);
      expect(text).not.toMatch(TECH);
      expect(text).not.toMatch(/token|SIJ_API/i);
    }
  });

  it("rótulos de módulo e de Configurações usam o nome do cliente", () => {
    expect(MODULE_LABELS.sij).toBe("Monitoramento jurídico");
    const titles = [...SETTINGS_ITEMS, ...MARKETPLACE_MODULES].map(
      (item) => item.titulo,
    );
    for (const title of titles) expect(title).not.toMatch(TECH);
  });

  it("cartões renderizados não mostram DJEN/SIJ", () => {
    const html = [
      renderToStaticMarkup(createElement(OabsMonitoradasCard)),
      renderToStaticMarkup(
        createElement(SijForaDoPlano, { podeContratar: true }),
      ),
    ].join("\n");
    // A citação da fonte oficial é a única exceção permitida.
    expect(html).toContain(FONTE_PUBLICACOES_JUDICIAIS);
    expect(html.replaceAll(FONTE_PUBLICACOES_JUDICIAIS, "")).not.toMatch(TECH);
    expect(html).toContain("Monitoramento jurídico".toLowerCase());
  });
});
