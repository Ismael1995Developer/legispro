import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";
import { Select } from "./Select";
import { SegmentedControl } from "./segmented-control";

describe("controles reutilizáveis", () => {
  it("expõe variantes, seleção e estado de carregamento do botão", () => {
    const primary = renderToStaticMarkup(
      createElement(Button, { selected: true }, "Salvar"),
    );
    const loading = renderToStaticMarkup(
      createElement(Button, { loading: true }, "Salvando"),
    );
    expect(primary).toContain("bg-primary");
    expect(primary).toContain('aria-pressed="true"');
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("disabled");
  });

  it("reserva espaço para a seta e associa mensagem de erro ao select", () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        label: "Cliente",
        error: "Selecione um cliente",
        options: [{ value: "1", label: "Um nome de cliente muito longo" }],
      }),
    );
    expect(html).toContain("appearance-none");
    expect(html).toContain("pr-10");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Selecione um cliente");
  });

  it("mantém contraste e semântica de seleção no controle segmentado", () => {
    const html = renderToStaticMarkup(
      createElement(SegmentedControl, {
        ariaLabel: "Visualização",
        value: "lista",
        onChange: vi.fn(),
        options: [
          { value: "lista", label: "Lista" },
          { value: "mes", label: "Mês" },
        ],
      }),
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("bg-primary text-white");
  });
});
