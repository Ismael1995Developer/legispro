import { describe, expect, it } from "vitest";
import {
  EXAMPLE_PUBLICATION_TEXT,
  taskSuggestionTitle,
  RESTRICTED_CONTENT_MESSAGE,
  analyzePublicationText,
} from "./first-analysis";

describe("analyzePublicationText (Feature-074.7)", () => {
  it("exemplo fictício: sugere conferir os documentos, sem inventar o resto", () => {
    const result = analyzePublicationText(EXAMPLE_PUBLICATION_TEXT);
    expect(result.restricted).toBe(false);
    expect(result.text).toBe(EXAMPLE_PUBLICATION_TEXT);
    expect(result.sugestao).toEqual({
      key: "documentos",
      value: "Conferir os documentos juntados",
      evidence:
        "Intime-se a parte autora para se manifestar sobre os documentos juntados.",
    });
    expect(result.orgao?.value).toBe("Vara Cível de Exemplo");
    expect(result.tipoComunicacao?.value).toBe("Intimação");
    // Nada que não esteja no texto.
    expect(result.cnj).toBeNull();
    expect(result.tribunal).toBeNull();
    expect(result.classe).toBeNull();
    expect(result.datas).toEqual([]);
    expect(result.audiencia).toBeNull();
    expect(result.valores).toEqual([]);
  });

  it("CNJ só com dígito verificador válido; tribunal pelo próprio número", () => {
    // 0000001-15.2026.8.21.0001: DV calculado pela regra do CNJ (fictício).
    const valid = analyzePublicationText(
      "Processo 0000001-15.2026.8.21.0001. Classe: Procedimento Comum Cível. Intime-se.",
    );
    expect(valid.cnj?.value).toBe("0000001-15.2026.8.21.0001");
    expect(valid.cnj?.evidence).toBe("Processo 0000001-15.2026.8.21.0001.");
    expect(valid.tribunal).toBe("TJRS");
    expect(valid.classe?.value).toBe("Procedimento Comum Cível");

    const invalid = analyzePublicationText(
      "Processo 0000001-16.2026.8.21.0001. Intime-se.",
    );
    expect(invalid.cnj).toBeNull();
    expect(invalid.tribunal).toBeNull();
  });

  it("datas citadas vêm discriminadas com a frase, e nunca viram prazo", () => {
    const result = analyzePublicationText(
      "Documento juntado em 08/10/2026. Designada audiência de conciliação para o dia 20/01/2027 às 14h00.",
    );
    expect(result.datas.map((d) => d.value)).toEqual([
      "08/10/2026",
      "20/01/2027",
    ]);
    expect(result.datas[0]!.evidence).toBe("Documento juntado em 08/10/2026.");
    expect(result.audiencia).toMatchObject({
      value: "20/01/2027",
      time: "14:00",
    });
    expect(result.sugestao?.value).toBe("Conferir a audiência indicada");
    expect(result).not.toHaveProperty("prazo");
  });

  it("sem base no texto não há sugestão", () => {
    const result = analyzePublicationText("Publique-se.");
    expect(result.sugestao).toBeNull();
    expect(result.categoria).toBeNull();
  });

  it("sigilo interrompe a análise e não devolve o texto", () => {
    const result = analyzePublicationText(
      "Processo sigiloso. Intime-se a parte autora para se manifestar sobre os documentos juntados.",
    );
    expect(result.restricted).toBe(true);
    expect(result.text).toBe("");
    expect(result.sugestao).toBeNull();
    expect(RESTRICTED_CONTENT_MESSAGE).toBe(
      "Conteúdo restrito. Consulte o tribunal com seu acesso autorizado.",
    );
  });

  it("título da sugestão só por chave conhecida", () => {
    expect(taskSuggestionTitle("documentos")).toBe(
      "Conferir os documentos juntados",
    );
    expect(taskSuggestionTitle("toString")).toBeNull();
    expect(taskSuggestionTitle("<script>")).toBeNull();
    expect(taskSuggestionTitle(undefined)).toBeNull();
  });

  it("limita o tamanho do texto analisado", () => {
    const result = analyzePublicationText("a".repeat(30_000));
    expect(result.text).toHaveLength(20_000);
  });
});
