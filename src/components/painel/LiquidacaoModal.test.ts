import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import LiquidacaoModal, { availableKinds } from "./LiquidacaoModal";
import type { EntryDTO } from "@/lib/financeiro/types";

const entry = {
  id: 1,
  type: "receita",
  description: "Honorários — cliente fictício",
  amount: 800,
  originalAmount: 1000,
  paidAmount: 300,
  paidAt: "2026-11-10",
  remainingAmount: 500,
  status: "parcial",
  paymentMethod: "pix",
  agreementInstallmentId: null,
} as unknown as EntryDTO;

describe("availableKinds", () => {
  it("em aberto: pagamento, abatimentos e acréscimos", () => {
    expect(availableKinds(entry)).toEqual([
      "pagamento",
      "desconto",
      "perda",
      "ajuste_autorizado",
      "juros",
      "multa",
      "correcao",
      "adiantamento",
      "outro_ajuste",
    ]);
  });

  it("parcela de acordo não oferece abatimento", () => {
    expect(
      availableKinds({ ...entry, agreementInstallmentId: 9 }),
    ).not.toContain("desconto");
  });

  it("quitado: só acréscimos", () => {
    expect(availableKinds({ ...entry, remainingAmount: 0 })).toEqual([
      "juros",
      "multa",
      "correcao",
      "adiantamento",
      "outro_ajuste",
    ]);
  });
});

describe("LiquidacaoModal", () => {
  const render = (e: EntryDTO | null) =>
    renderToStaticMarkup(
      createElement(LiquidacaoModal, {
        entry: e,
        onClose: vi.fn(),
        onChanged: vi.fn(),
        onUndoLegacy: vi.fn(),
      }),
    );

  it("fechado não renderiza nada", () => {
    expect(render(null)).toBe("");
  });

  it("mostra original, devido, pago e saldo; campos rotulados com alvo de 44px", () => {
    const html = render(entry);
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Valor original: R$");
    expect(html).toMatch(/Saldo: R\$\s?500,00/);
    expect(html).toContain('for="liq-tipo"');
    expect(html).toContain('for="liq-valor"');
    expect(html).toContain('for="liq-data"');
    expect(html).toContain("min-h-11");
    expect(html).toContain("Completar recebimento");
    expect(html).toContain("Confirmar recebimento");
    expect(html).toContain("Não faz transferência bancária");
    expect(html).not.toContain("prompt");
  });
});
