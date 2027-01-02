import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProcessTracking } from "@/lib/dashboard/processual-repository";
import { ProcessTrackingCards } from "./ProcessTrackingSection";

const full: ProcessTracking = {
  monitoring: true,
  processosAtivos: 12,
  novasPublicacoes: 0,
  publicacoesAbertas: 3,
  sugestoesPendentes: 2,
  movidasAutomaticamente: 1,
  acordosAtivos: 4,
  parcelasAVencer: 5,
  processosSemAtualizacao: 6,
  lastSync: { status: "PARTIAL", startedAt: "2027-01-02T12:00:00.000Z" },
};
const html = (data: ProcessTracking) =>
  renderToStaticMarkup(
    <ProcessTrackingCards data={data} periodLabel="Janeiro / 2027" />,
  );

describe("ProcessTrackingCards", () => {
  it("mostra todos os cartões, inclusive o zero real", () => {
    const out = html(full);
    expect(out.match(/<a /g)).toHaveLength(8);
    expect(out).toMatch(/Novas publicações.*?>0</);
    expect(out).toContain("parcial");
  });

  it("sem monitoramento avançado, esconde publicações e sincronização", () => {
    const out = html({
      ...full,
      monitoring: false,
      novasPublicacoes: null,
      publicacoesAbertas: null,
      sugestoesPendentes: null,
      movidasAutomaticamente: null,
      processosSemAtualizacao: null,
      lastSync: null,
    });
    expect(out.match(/<a /g)).toHaveLength(3);
    expect(out).not.toContain("publicaç");
    expect(out).not.toContain("sincronização");
  });

  it("sem acesso a nada, explica em vez de mostrar zeros", () => {
    const out = html({
      monitoring: false,
      processosAtivos: null,
      novasPublicacoes: null,
      publicacoesAbertas: null,
      sugestoesPendentes: null,
      movidasAutomaticamente: null,
      acordosAtivos: null,
      parcelasAVencer: null,
      processosSemAtualizacao: null,
      lastSync: null,
    });
    expect(out).toContain("não tem acesso");
    expect(out).not.toContain("<a ");
  });
});
