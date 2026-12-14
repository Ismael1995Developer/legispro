import { describe, expect, it } from "vitest";
import {
  entryActions,
  entryStatusLabel,
  formatSignedBRL,
  overdueLabel,
  settleActionLabel,
} from "./entry-presentation";
import type { EntryDTO } from "./types";

const e = (over: Partial<EntryDTO> = {}) =>
  ({
    type: "despesa",
    status: "pendente",
    recurrenceId: null,
    agreementInstallmentId: null,
    dueDate: "2026-12-10",
    ...over,
  }) as EntryDTO;
const ALL = { canEdit: true, canDelete: true };

describe("apresentação do lançamento", () => {
  it("baixa: o verbo segue o tipo e some em quitado e cancelado", () => {
    expect(settleActionLabel(e())).toBe("Registrar pagamento");
    expect(settleActionLabel(e({ status: "vencido" }))).toBe(
      "Registrar pagamento",
    );
    expect(settleActionLabel(e({ type: "receita" }))).toBe(
      "Registrar recebimento",
    );
    expect(settleActionLabel(e({ type: "receita", status: "parcial" }))).toBe(
      "Completar recebimento",
    );
    expect(settleActionLabel(e({ status: "pago" }))).toBeNull();
    expect(settleActionLabel(e({ status: "cancelado" }))).toBeNull();
  });

  it("quitado: Recebido na receita, Pago na despesa", () => {
    expect(entryStatusLabel(e({ type: "receita", status: "pago" }))).toBe(
      "Recebido",
    );
    expect(entryStatusLabel(e({ status: "pago" }))).toBe("Pago");
  });

  it("sinal e valor nunca quebram a linha", () => {
    const value = formatSignedBRL(e(), 50);
    expect(value).not.toContain(" ");
    expect(value.replace(/ /g, " ")).toBe("− R$ 50,00");
  });

  it("atraso só em vencido", () => {
    const late = e({ status: "vencido", dueDate: "2026-12-13" });
    expect(overdueLabel(late, "2026-12-14")).toBe("há 1 dia");
    expect(overdueLabel(late, "2026-12-16")).toBe("há 3 dias");
    expect(overdueLabel(e(), "2026-12-16")).toBeNull();
  });

  it("excluir: nunca com baixa, recorrência, acordo ou sem permissão", () => {
    expect(entryActions(e(), ALL).delete).toBe(true);
    for (const over of [
      { status: "pago" as const },
      { status: "parcial" as const },
      { recurrenceId: 7 },
      { agreementInstallmentId: 9 },
    ])
      expect(entryActions(e(over), ALL).delete).toBe(false);
    expect(entryActions(e(), { canEdit: true, canDelete: false }).delete).toBe(
      false,
    );
  });

  it("só leitura: nenhuma ação de escrita", () => {
    const none = { canEdit: false, canDelete: false };
    expect(Object.values(entryActions(e(), none))).not.toContain(true);
    expect(
      Object.values(entryActions(e({ status: "pago" }), none)),
    ).not.toContain(true);
  });
});
