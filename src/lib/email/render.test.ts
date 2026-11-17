import { describe, expect, it } from "vitest";
import { renderEmailTemplate } from "./render";
import { UserInviteEmail } from "./templates/user-invite";
import { ReminderEmail } from "./templates/reminder";
import { OwnerWelcomeEmail } from "./templates/owner-welcome";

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
    expect(html).toMatch(/max-width:\s*560px/);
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

describe("renderEmailTemplate — OwnerWelcomeEmail (boas-vindas sem senha)", () => {
  const props = {
    recipientName: "Titular Exemplo",
    tenantName: "Escritório Exemplo",
    email: "titular@exemplo.test",
    setPasswordUrl:
      "https://legispro.exemplo.test/painel/definir-senha#t=7.tokenficticio",
    recoverUrl: "https://legispro.exemplo.test/painel/recuperar-senha",
    linkValidHours: 72,
  };

  it("leva o botão 'Definir minha senha' com o link e o caminho de recuperação", async () => {
    const { html, text } = await renderEmailTemplate(OwnerWelcomeEmail(props));
    expect(html).toContain("Definir minha senha");
    expect(html).toContain(props.setPasswordUrl);
    expect(html).toContain(props.recoverUrl);
    expect(text).toContain("72 horas");
    expect(text).toContain("titular@exemplo.test");
  });

  it("nunca escreve senha no e-mail", async () => {
    const { html, text } = await renderEmailTemplate(OwnerWelcomeEmail(props));
    for (const body of [html, text]) {
      expect(body).not.toMatch(/senha tempor[aá]ria/i);
      expect(body).not.toMatch(/sua senha [ée]:/i);
    }
  });
});

describe("boas-vindas com marca, plano e oferta (Feature-037)", () => {
  const props = {
    recipientName: "Titular Exemplo",
    tenantName: "Escritório Exemplo",
    email: "titular@exemplo.test",
    setPasswordUrl:
      "https://legispro.exemplo.test/painel/definir-senha#t=7.tokenficticio",
    recoverUrl: "https://legispro.exemplo.test/painel/recuperar-senha",
    linkValidHours: 72,
  };
  const upgrade = {
    title: "Conheça o plano Plus",
    priceLabel: "R$ 119,90/mês, a partir da próxima renovação.",
    highlights: ["Usuários: até 5", "Módulo Financeiro"],
    url: "https://leadforgedigital.com.br/conta/plano?produto=erp_juridico&plano=plus&ciclo=monthly",
    cta: "Quero o Plus",
  };

  it("logo da marca com URL absoluta e alt", async () => {
    const { html } = await renderEmailTemplate(OwnerWelcomeEmail(props));
    expect(html).toMatch(/<img[^>]+src="https?:\/\/[^"]+\/brand\/logo\.png"/);
    expect(html).toContain('alt="LegisPro"');
    expect(html).toContain("Seu escritório está pronto");
  });

  it("com plano e oferta: nome do plano, bloco e link da LeadForge", async () => {
    const { html, text } = await renderEmailTemplate(
      OwnerWelcomeEmail({ ...props, planLabel: "Basic", upgrade }),
    );
    expect(html).toContain("Basic");
    expect(html).toContain("Conheça o plano Plus");
    expect(html).toContain("Usuários: até 5");
    expect(html).toContain(upgrade.url.replace(/&/g, "&amp;"));
    expect(text).toContain("Quero o Plus");
  });

  it("sem plano, sem oferta (provision antigo)", async () => {
    const { html } = await renderEmailTemplate(OwnerWelcomeEmail(props));
    expect(html).not.toContain("Próximo passo para o seu escritório");
    expect(html).toContain("Definir minha senha");
  });
});
