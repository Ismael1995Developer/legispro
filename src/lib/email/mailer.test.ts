import { describe, expect, it } from "vitest";
import { DEFAULT_FROM_NAME, mailFrom } from "./mailer";

describe("mailFrom — remetente dos e-mails do LegisPro", () => {
  it("usa o EMAIL_FROM (no-reply@), não a conta de login do SMTP", () => {
    expect(
      mailFrom({
        EMAIL_FROM: "no-reply@exemplo.test",
        SMTP_USER: "contato@exemplo.test",
      }),
    ).toBe(`"LegisPro · LeadForge Digital" <no-reply@exemplo.test>`);
  });

  it("o nome padrão é 'LegisPro · LeadForge Digital'", () => {
    expect(DEFAULT_FROM_NAME).toBe("LegisPro · LeadForge Digital");
  });

  it("aceita EMAIL_FROM no formato 'Nome <endereço>' e EMAIL_FROM_NAME por cima", () => {
    expect(
      mailFrom({ EMAIL_FROM: `"Outro Nome" <no-reply@exemplo.test>` }),
    ).toBe(`"Outro Nome" <no-reply@exemplo.test>`);
    expect(
      mailFrom({
        EMAIL_FROM: "Outro <no-reply@exemplo.test>",
        EMAIL_FROM_NAME: "Nome da Env",
      }),
    ).toBe(`"Nome da Env" <no-reply@exemplo.test>`);
  });

  it("sem EMAIL_FROM válido, cai no SMTP_USER (compatível com o que já roda)", () => {
    for (const bad of [undefined, "", "   ", "sem-arroba", "a@b"]) {
      expect(
        mailFrom({ EMAIL_FROM: bad, SMTP_USER: "contato@exemplo.test" }),
      ).toBe(`"LegisPro · LeadForge Digital" <contato@exemplo.test>`);
    }
  });

  it("aspas no nome não quebram o cabeçalho", () => {
    expect(
      mailFrom({
        EMAIL_FROM: "no-reply@exemplo.test",
        EMAIL_FROM_NAME: 'Nome "com" aspas',
      }),
    ).toBe(`"Nome com aspas" <no-reply@exemplo.test>`);
  });
});
