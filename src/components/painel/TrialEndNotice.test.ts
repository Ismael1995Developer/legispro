import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TrialEndNotice from "./TrialEndNotice";

// Feature-074: aviso do fim do teste do titular.
const END = new Date("2026-12-23T13:00:00.000Z");
const html = (endsAt: Date | null, now: Date) =>
  renderToStaticMarkup(createElement(TrialEndNotice, { endsAt, now }));

describe("TrialEndNotice", () => {
  it("teste ativo: data no horário de Brasília, em role=status, com acesso aos planos", () => {
    const out = html(END, new Date("2026-12-20T12:00:00.000Z"));
    expect(out).toContain('role="status"');
    expect(out).toContain("Teste grátis até 23/12/2026 às 10:00");
    expect(out).toContain('href="/painel/configuracoes/plano-e-cobranca"');
  });

  it("teste encerrado: avisa sem falar em perda de dados", () => {
    const out = html(END, new Date("2026-12-24T12:00:00.000Z"));
    expect(out).toContain("terminou em 23/12/2026 às 10:00");
    expect(out).toContain("Seus dados continuam guardados");
  });

  it("sem fim gravado: nada", () => {
    expect(html(null, END)).toBe("");
  });
});
