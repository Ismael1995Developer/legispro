import { describe, it, expect } from "vitest";
import {
  parseGoogleDate,
  resolveShadowCategory,
  type ExistingShadow,
} from "./google-shadow";

describe("parseGoogleDate — bug real de produção (evento de dia inteiro chegava um dia antes)", () => {
  it('evento de dia inteiro ("YYYY-MM-DD", sem hora) ancora ao meio-dia em São Paulo, não meia-noite UTC', () => {
    // `new Date("2026-08-18")` puro é 2026-08-18T00:00:00.000Z — meia-noite
    // UTC, que em UTC-3 (Brasil) já é 17/08 21h. Lido de volta com getters
    // locais (como faz `AgendaView.dayKey`), o evento caía no dia 17 — um
    // antes do que estava marcado no Google Agenda. Ancorado ao meio-dia
    // (-03:00 explícito), o instante fica bem longe de qualquer fronteira
    // de dia nos dois sentidos.
    expect(parseGoogleDate("2026-08-18").toISOString()).toBe(
      "2026-08-18T15:00:00.000Z",
    );
  });

  it("evento com hora (dateTime, já traz timezone) é interpretado como veio, sem reancorar", () => {
    expect(parseGoogleDate("2026-08-18T14:00:00-03:00").toISOString()).toBe(
      "2026-08-18T17:00:00.000Z",
    );
  });

  it("virada de ano continua no dia certo (31/12 não escorrega pra 30/12)", () => {
    expect(parseGoogleDate("2026-12-31").toISOString()).toBe(
      "2026-12-31T15:00:00.000Z",
    );
  });
});

describe("resolveShadowCategory", () => {
  it("classifica automaticamente quando não há sombra existente", () => {
    const r = resolveShadowCategory(
      { title: "Audiência de instrução", description: null },
      undefined,
    );
    expect(r).toEqual({ category: "AUDIENCIA", categorySource: "AUTO" });
  });

  it("reclassifica no resync enquanto a categoria for AUTO", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "OUTRO",
      categorySource: "AUTO",
    };
    // Título mudou no Google e agora bate com outra regra — deve atualizar.
    const r = resolveShadowCategory(
      { title: "Reunião com o cliente (Zoom)", description: null },
      existing,
    );
    expect(r).toEqual({ category: "REUNIAO", categorySource: "AUTO" });
  });

  it("preserva a categoria manual mesmo que o título mude no Google", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "PERICIA",
      categorySource: "MANUAL",
    };
    const r = resolveShadowCategory(
      { title: "Reunião de alinhamento", description: null },
      existing,
    );
    expect(r).toEqual({ category: "PERICIA", categorySource: "MANUAL" });
  });
});
