import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProcessNumberCopy } from "./ProcessNumberCopy";
import {
  ProcessIdentity,
  RESTRICTED_CLIENT_LABEL,
  UNLINKED_CLIENT_LABEL,
  clientDisplayName,
} from "./ProcessIdentity";

// CNJ sintético com dígito verificador válido.
const CNJ = "00012340320268260100";
const MASKED = "0001234-03.2026.8.26.0100";
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(node);

describe("ProcessNumberCopy", () => {
  it("mostra o CNJ formatado e um botão acessível de copiar", () => {
    const out = html(createElement(ProcessNumberCopy, { number: CNJ }));
    expect(out).toContain(MASKED);
    expect(out).toContain(`aria-label="Copiar número do processo ${MASKED}"`);
    expect(out).toContain('type="button"');
    // Aviso de status sempre no DOM (leitor de tela), vazio e oculto no início.
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-live="polite"');
    expect(out).not.toContain("Copiado");
  });

  it("já mascarado continua igual; vazio não renderiza nada", () => {
    expect(
      html(createElement(ProcessNumberCopy, { number: MASKED })),
    ).toContain(MASKED);
    expect(html(createElement(ProcessNumberCopy, { number: null }))).toBe("");
    expect(html(createElement(ProcessNumberCopy, { number: "  " }))).toBe("");
  });

  it("iconOnly esconde o número, mas mantém o botão rotulado", () => {
    const out = html(
      createElement(ProcessNumberCopy, { number: CNJ, iconOnly: true }),
    );
    expect(out).not.toContain(`>${MASKED}<`);
    expect(out).toContain("Copiar número do processo");
  });
});

describe("ProcessIdentity", () => {
  it("cliente em destaque e CNJ secundário", () => {
    const out = html(
      createElement(ProcessIdentity, {
        clientName: "Maria Exemplo",
        processNumber: CNJ,
      }),
    );
    expect(out.indexOf("Maria Exemplo")).toBeLessThan(out.indexOf(MASKED));
  });

  it("sem cliente vinculado: 'Cliente não vinculado', nunca um nome inventado", () => {
    for (const clientName of [null, undefined, "", "   "]) {
      const out = html(
        createElement(ProcessIdentity, { clientName, processNumber: CNJ }),
      );
      expect(out).toContain(UNLINKED_CLIENT_LABEL);
    }
  });

  it("sem CNJ: rótulo de pendência, ou nada com pendingLabel null", () => {
    expect(
      html(
        createElement(ProcessIdentity, {
          clientName: "A",
          processNumber: null,
        }),
      ),
    ).toContain("Aguardando protocolo");
    const out = html(
      createElement(ProcessIdentity, {
        clientName: "A",
        processNumber: null,
        pendingLabel: null,
      }),
    );
    expect(out).not.toContain("Aguardando protocolo");
    expect(out).not.toContain("<button");
  });
});

describe("cliente restrito × não vinculado", () => {
  it("restrito mostra rótulo próprio e nunca o nome, mesmo que ele seja enviado", () => {
    const out = html(
      createElement(ProcessIdentity, {
        clientName: "Nome Protegido",
        clientAccess: "restricted",
        processNumber: CNJ,
      }),
    );
    expect(out).toContain(RESTRICTED_CLIENT_LABEL);
    expect(out).not.toContain("Nome Protegido");
    expect(out).not.toContain(UNLINKED_CLIENT_LABEL);
  });

  it("clientDisplayName distingue os três estados", () => {
    expect(clientDisplayName("Maria Exemplo", "ok")).toBe("Maria Exemplo");
    expect(clientDisplayName(null, "unlinked")).toBe(UNLINKED_CLIENT_LABEL);
    expect(clientDisplayName(null, undefined)).toBe(UNLINKED_CLIENT_LABEL);
    expect(clientDisplayName("Nome Protegido", "restricted")).toBe(
      RESTRICTED_CLIENT_LABEL,
    );
  });
});
