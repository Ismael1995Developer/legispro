/**
 * Etapa 3C (A5) — restrições fixas das notificações jurídicas, conferidas no
 * código: nenhum envio externo (e-mail, WhatsApp, SMS, push), nenhuma
 * chamada ao fornecedor, nenhuma IA, nenhum prazo criado e nenhum aviso
 * marcado como urgente.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) =>
  readFileSync(join(process.cwd(), "src", rel), "utf8");

const FILES = [
  "lib/notificacoes/juridicas.ts",
  "lib/notificacoes/central.ts",
  "lib/publicacoes/notify-responsible.ts",
];

describe("notificações jurídicas — restrições", () => {
  it.each(FILES)(
    "%s não envia nada para fora nem chama fornecedor ou IA",
    (f) => {
      const src = read(f);
      const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
      for (const path of imports) {
        expect(path).not.toMatch(
          /email|mailer|whatsapp|sms|push|sij\/client|djen|\/ia\/(?!leadforge-client)|openai|anthropic/i,
        );
      }
      expect(src).not.toMatch(/\.deadline\.|createReminder|critical:\s*true/);
    },
  );
});
