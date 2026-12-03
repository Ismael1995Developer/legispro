import { describe, expect, it } from "vitest";
import {
  hearingPrefillHref,
  readHearingPrefill,
} from "./hearing-candidate-link";

/**
 * O link da caixa/Dashboard/Agenda e a leitura no formulário do processo
 * precisam falar a mesma língua: foi a falta do lado que lê que fazia
 * "Registrar audiência" abrir a ficha sem o formulário preenchido.
 */
describe("link de audiência a confirmar", () => {
  it("ida e volta preservam data, hora, tipo e comunicação", () => {
    const href = hearingPrefillHref({
      processId: 42,
      publicationId: 9,
      date: "2027-03-10",
      time: "09:30",
      type: "Instrução",
    });
    expect(href.startsWith("/painel/processos/42?")).toBe(true);
    const search = href.slice(href.indexOf("?"));
    expect(readHearingPrefill(search)).toEqual({
      date: "2027-03-10",
      time: "09:30",
      type: "Instrução",
      publicationId: 9,
    });
  });

  it("sem data ou hora: abre o formulário vazio nesses campos", () => {
    const href = hearingPrefillHref({
      processId: 1,
      publicationId: 2,
      date: null,
      time: null,
      type: null,
    });
    expect(readHearingPrefill(href.slice(href.indexOf("?")))).toEqual({
      date: "",
      time: "",
      type: "",
      publicationId: 2,
    });
  });

  it("ignora valores fora do formato e link sem o parâmetro", () => {
    expect(
      readHearingPrefill("?novaAudiencia=10/03/2027&hora=9h&publicacao=-1"),
    ).toEqual({ date: "", time: "", type: "", publicationId: null });
    expect(readHearingPrefill("?aba=prazos")).toBeNull();
  });
});
