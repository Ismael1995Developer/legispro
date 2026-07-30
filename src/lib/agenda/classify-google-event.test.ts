import { describe, it, expect } from "vitest";
import { classifyGoogleEvent } from "./classify-google-event";

describe("classifyGoogleEvent", () => {
  it("classifica audiência (com acento)", () => {
    expect(classifyGoogleEvent({ title: "Audiência de instrução" })).toBe(
      "AUDIENCIA",
    );
  });

  it("classifica audiencia (sem acento, minúsculo)", () => {
    expect(classifyGoogleEvent({ title: "audiencia trabalhista" })).toBe(
      "AUDIENCIA",
    );
  });

  it("classifica AUDIÊNCIA (maiúsculo, com acento)", () => {
    expect(classifyGoogleEvent({ title: "AUDIÊNCIA DE CONCILIAÇÃO" })).toBe(
      "AUDIENCIA",
    );
  });

  it("classifica prazo por 'vencimento'", () => {
    expect(classifyGoogleEvent({ title: "Vencimento do prazo recursal" })).toBe(
      "PRAZO",
    );
  });

  it("classifica prazo por 'data limite'", () => {
    expect(classifyGoogleEvent({ title: "Data limite para entrega" })).toBe(
      "PRAZO",
    );
  });

  it("classifica perícia (com acento) e pericial", () => {
    expect(classifyGoogleEvent({ title: "Perícia médica" })).toBe("PERICIA");
    expect(classifyGoogleEvent({ title: "Exame pericial" })).toBe("PERICIA");
  });

  it("classifica pericia (sem acento)", () => {
    expect(classifyGoogleEvent({ title: "pericia agendada" })).toBe("PERICIA");
  });

  it("classifica reunião por 'meet', 'teams' e 'zoom'", () => {
    expect(classifyGoogleEvent({ title: "Google Meet com cliente" })).toBe(
      "REUNIAO",
    );
    expect(classifyGoogleEvent({ title: "Chamada no Teams" })).toBe("REUNIAO");
    expect(classifyGoogleEvent({ title: "Sala do Zoom" })).toBe("REUNIAO");
    expect(classifyGoogleEvent({ title: "Reunião interna" })).toBe("REUNIAO");
  });

  it("classifica agendamento/atendimento/consulta", () => {
    expect(classifyGoogleEvent({ title: "Agendamento cliente novo" })).toBe(
      "AGENDAMENTO",
    );
    expect(classifyGoogleEvent({ title: "Atendimento presencial" })).toBe(
      "AGENDAMENTO",
    );
    expect(classifyGoogleEvent({ title: "Consulta inicial" })).toBe(
      "AGENDAMENTO",
    );
  });

  it("cai em OUTRO quando nada corresponde", () => {
    expect(classifyGoogleEvent({ title: "Almoço com a equipe" })).toBe("OUTRO");
  });

  it("considera a descrição, não só o título", () => {
    expect(
      classifyGoogleEvent({
        title: "Compromisso",
        description: "Link do Zoom: https://zoom.us/j/123",
      }),
    ).toBe("REUNIAO");
  });

  it("prioriza AUDIENCIA quando título contém múltiplas palavras-chave", () => {
    // "audiência" aparece antes de "reunião" na ordem de regras.
    expect(
      classifyGoogleEvent({ title: "Audiência (reunião preparatória antes)" }),
    ).toBe("AUDIENCIA");
  });
});
