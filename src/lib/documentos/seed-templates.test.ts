import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * DECOUPLE-DOC-01 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md) —
 * prisma/seed-document-templates.json é semeado globalmente (sem tenantId,
 * ver scripts/init-db.js) toda vez que o container sobe. Antes, o corpo da
 * Procuração e dos 3 Contratos de Honorários tinha a identidade real da
 * Karine Paulino (nome, OAB, endereço, telefone, e-mail) hardcoded como a
 * parte CONTRATADA/OUTORGADA — todo novo tenant herdava documentos com a
 * identidade de outra pessoa. Trocado por variáveis {{}} já existentes no
 * motor de render (nome_advogado/oab/endereco_escritorio/etc., ver
 * src/lib/documentos/render.ts), preenchidas em tempo de render a partir de
 * OFFICE (src/lib/documentos/office.ts, configurável por ambiente, vazio por
 * padrão). Este teste trava esse conteúdo: nenhum template padrão pode
 * voltar a carregar a identidade de uma pessoa específica.
 */

interface SeedTemplate {
  name: string;
  content: string;
}

function loadSeedTemplates(): SeedTemplate[] {
  const raw = readFileSync(
    join(__dirname, "../../../prisma/seed-document-templates.json"),
    "utf8",
  );
  return JSON.parse(raw);
}

const FORBIDDEN_PATTERNS: RegExp[] = [
  /karine/i,
  /paulino/i,
  /137\.760/, // OAB da Karine
  /99214-3922/, // telefone/WhatsApp da Karine
  /advkarinecorreia/i, // e-mail pessoal da Karine
  /67\.112\.211\/0001-97/, // CNPJ da Karine
  /marqu[êe]s do herval/i, // endereço da Karine
];

describe("prisma/seed-document-templates.json", () => {
  const templates = loadSeedTemplates();

  it("carrega ao menos os templates padrão esperados", () => {
    expect(templates.length).toBeGreaterThan(0);
  });

  it.each(FORBIDDEN_PATTERNS.map((p) => [p.toString(), p] as const))(
    "nenhum template contém %s",
    (_label, pattern) => {
      for (const tpl of templates) {
        expect(
          pattern.test(tpl.content),
          `template "${tpl.name}" contém identidade pessoal (padrão ${pattern})`,
        ).toBe(false);
      }
    },
  );

  it("templates de contrato usam {{nome_advogado}}/{{oab}} em vez de identidade fixa na assinatura", () => {
    const contratos = templates.filter((t) => t.name.includes("Contrato"));
    expect(contratos.length).toBeGreaterThan(0);
    for (const tpl of contratos) {
      expect(tpl.content).toContain("{{nome_advogado}} — {{oab}}");
    }
  });
});
