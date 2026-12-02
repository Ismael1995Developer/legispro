import { describe, expect, it } from "vitest";
import { extractHearingHint, findHearingMention } from "./hearing-hint";
import { classifyPublication } from "./classify";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

describe("extractHearingHint", () => {
  it.each([
    [
      "Designada audiência de conciliação para o dia 01/12/2026 às 10h00.",
      "2026-12-01",
      "10:00",
    ],
    [
      "Audiência una redesignada para 15/01/2027, às 14:30, presencial.",
      "2027-01-15",
      "14:30",
    ],
    [
      "Mantida a audiência de instrução do dia 03/02/2027 às 9h.",
      "2027-02-03",
      "09:00",
    ],
    ["Audiência telepresencial designada para 20/03/2027.", "2027-03-20", null],
  ])("%s", (text, date, time) => {
    expect(extractHearingHint(text)).toEqual({ date, time });
  });

  it("fixture do SIJ (item de audiência)", () => {
    expect(extractHearingHint(fixture.cases[0].texto)).toEqual({
      date: "2026-12-01",
      time: "10:00",
    });
  });

  it("sem 'audiência' ou sem data válida: null", () => {
    expect(
      extractHearingHint("Prazo de 15 dias a contar de 01/12/2026."),
    ).toBeNull();
    expect(
      extractHearingHint("Audiência a ser designada oportunamente."),
    ).toBeNull();
    expect(extractHearingHint("Audiência em 45/13/2026.")).toBeNull();
    // Dia que não existe no calendário não é sugerido ao formulário.
    expect(
      extractHearingHint("Designada audiência para o dia 31/02/2027 às 10h."),
    ).toBeNull();
  });

  it("data que não é o agendamento não vira sugestão (caso real, anonimizado)", () => {
    expect(
      extractHearingHint(
        "Designação de audiência visando a instrução processual. Consoante manifestação anexada em 08/10/2026, a prova testemunhal teria como desiderato…",
      ),
    ).toBeNull();
    expect(
      extractHearingHint(
        "A audiência deverá ser acessada pelo link a seguir: https://exemplo",
      ),
    ).toBeNull();
  });
});

describe("findHearingMention", () => {
  it("devolve tipo escrito no texto e o trecho original como evidência", () => {
    const text =
      "Fica V. Sa. notificado para comparecer à audiência de instrução telepresencial que será realizada em 10/03/2027 às 09h30, pelo link informado.";
    const mention = findHearingMention(text);
    expect(mention).toMatchObject({
      date: "2027-03-10",
      time: "09:30",
      type: "Instrução",
    });
    // Trecho do texto original, com acentos, contendo a data.
    expect(mention?.evidence).toContain("audiência de instrução");
    expect(mention?.evidence).toContain("10/03/2027 às 09h30");
  });

  it("sem tipo escrito, ou com dois tipos, o tipo fica para a pessoa", () => {
    expect(
      findHearingMention("Audiência telepresencial designada para 20/03/2027.")
        ?.type,
    ).toBeNull();
    expect(
      findHearingMention(
        "Audiência de instrução e julgamento designada para 20/03/2027 às 14h.",
      )?.type,
    ).toBeNull();
    expect(
      findHearingMention("Audiência UNA designada para 20/03/2027 às 14h.")
        ?.type,
    ).toBe("UNA");
  });

  it("acha a audiência mesmo quando a classificação é outra (recurso)", () => {
    const text =
      "Recebo o recurso ordinário interposto pela reclamada; às contrarrazões. Mantida a audiência de conciliação do dia 03/02/2027 às 9h.";
    expect(classifyPublication({ tipoDocumento: "Despacho", text })).toBe(
      "RECURSO",
    );
    expect(findHearingMention(text)).toMatchObject({
      date: "2027-02-03",
      time: "09:00",
      type: "Conciliação",
    });
  });

  it("evidência curta e marcada com reticências quando corta o texto", () => {
    const filler = "Texto anterior sem relação. ".repeat(10);
    const mention = findHearingMention(
      `${filler}Designada audiência para o dia 01/12/2026 às 10h00. ${filler}`,
    );
    expect(mention?.evidence.startsWith("…")).toBe(true);
    expect(mention?.evidence.endsWith("…")).toBe(true);
    expect(mention!.evidence.length).toBeLessThan(260);
  });
});
