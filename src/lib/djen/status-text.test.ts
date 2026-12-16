import { describe, expect, it } from "vitest";
import { djenStatusText } from "./status-text";

const base = {
  fonte: "DJEN" as const,
  periodo: "Comunicações mais recentes, até 15 por OAB",
  consultadoEm: "2026-12-16T13:30:00.000Z",
  ultimaConsultaOk: "2026-12-16T13:00:00.000Z",
  defasado: false,
};

describe("djenStatusText (Feature-074.8)", () => {
  it("zero legítimo não é falha", () => {
    const t = djenStatusText({ ...base, status: "sem_resultados" });
    expect(t.tone).toBe("info");
    expect(t.message).toContain("não há comunicação");
    expect(t.lastSuccess).toBe(
      "Última consulta bem-sucedida: 16/12/2026 10:00",
    );
  });

  it("falha com resultado antigo informa a defasagem", () => {
    const t = djenStatusText({
      ...base,
      status: "indisponivel",
      defasado: true,
    });
    expect(t.tone).toBe("warning");
    expect(t.message).toBe(
      "O Diário não respondeu agora. Tente de novo mais tarde. Exibindo o último resultado válido, de 16/12/2026 10:00.",
    );
  });

  it("limite e parcial são avisos; sem consulta anterior diz isso", () => {
    expect(djenStatusText({ ...base, status: "limite" }).tone).toBe("warning");
    expect(djenStatusText({ ...base, status: "parcial" }).message).toContain(
      "Cobertura parcial",
    );
    expect(
      djenStatusText({
        ...base,
        status: "indisponivel",
        ultimaConsultaOk: null,
      }).lastSuccess,
    ).toBe("Ainda não houve consulta bem-sucedida.");
  });
});
