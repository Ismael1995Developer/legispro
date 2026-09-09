import { describe, expect, it } from "vitest";
import { renderEmailTemplate } from "./render";
import { UserInviteEmail } from "./templates/user-invite";
import { ReminderEmail } from "./templates/reminder";

describe("renderEmailTemplate — UserInviteEmail", () => {
  it("renderiza HTML válido com os dados interpolados", async () => {
    const { html } = await renderEmailTemplate(
      UserInviteEmail({
        recipientName: "Maria Advogada",
        tenantName: "Escritório Exemplo",
        inviteUrl: "https://legispro.leadforgedigital.com.br/convite/abc123",
        invitedByName: "João Sócio",
      }),
    );

    expect(html).toContain("<!DOCTYPE html");
    expect(html).toContain("Maria Advogada");
    expect(html).toContain("Escritório Exemplo");
    expect(html).toContain("João Sócio");
    expect(html).toContain(
      "https://legispro.leadforgedigital.com.br/convite/abc123",
    );
  });

  it("inclui identidade LegisPro", async () => {
    const { html } = await renderEmailTemplate(
      UserInviteEmail({
        recipientName: "X",
        tenantName: "Y",
        inviteUrl: "https://example.com",
        invitedByName: "Z",
      }),
    );
    expect(html).toContain("LegisPro");
  });

  it("é responsivo — usa viewport meta e largura fluida (100%) com máximo definido", async () => {
    const { html } = await renderEmailTemplate(
      UserInviteEmail({
        recipientName: "X",
        tenantName: "Y",
        inviteUrl: "https://example.com",
        invitedByName: "Z",
      }),
    );
    expect(html).toContain('name="viewport"');
    expect(html).toContain('width="100%"');
    expect(html).toMatch(/max-width:\s*480px/);
  });

  it("gera fallback em texto puro sem tags HTML", async () => {
    const { text } = await renderEmailTemplate(
      UserInviteEmail({
        recipientName: "Maria Advogada",
        tenantName: "Escritório Exemplo",
        inviteUrl: "https://legispro.leadforgedigital.com.br/convite/abc123",
        invitedByName: "João Sócio",
      }),
    );
    expect(text).not.toContain("<");
    expect(text).not.toContain(">");
    expect(text).toContain("Maria Advogada");
    expect(text.length).toBeGreaterThan(10);
  });
});

describe("renderEmailTemplate — ReminderEmail", () => {
  it("renderiza HTML válido com título e data do lembrete", async () => {
    const { html } = await renderEmailTemplate(
      ReminderEmail({
        recipientName: "Ana",
        title: "Audiência — Processo 123",
        whenLabel: "Amanhã às 14h",
        detailUrl: "https://legispro.leadforgedigital.com.br/agenda/1",
      }),
    );
    expect(html).toContain("Audiência — Processo 123");
    expect(html).toContain("Amanhã às 14h");
  });

  it("não inclui nenhum campo de segredo/credencial no template", async () => {
    const { html } = await renderEmailTemplate(
      ReminderEmail({
        recipientName: "Ana",
        title: "T",
        whenLabel: "W",
        detailUrl: "https://example.com",
      }),
    );
    // Confirma que o template em si nunca embute config de SMTP/segredo —
    // ele só recebe dados já resolvidos pelo chamador.
    expect(html.toLowerCase()).not.toContain("smtp");
    expect(html.toLowerCase()).not.toContain("password");
  });
});
