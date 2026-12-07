import { describe, expect, it } from "vitest";
import {
  INTEGRATION_ITEMS,
  MARKETPLACE_MODULES,
  OPTION_SLUGS,
  SETTINGS_ITEMS,
  SETTINGS_TONES,
  findSettingsItem,
  sectionSlugs,
} from "./settings-items";
import { OPTION_KINDS } from "./options";

describe("itens de Configurações", () => {
  it("segue a ordem do desenho do dono", () => {
    expect(SETTINGS_ITEMS.map((i) => i.titulo)).toEqual([
      "Importação e exportação",
      "Gestão de parceiros",
      "Áreas de atuação",
      "Tipos de documento",
      "Documentos e identidade visual",
      "Tags de processos",
      "Etapas das ações",
      "Fluxos por área",
      "Categorias financeiras",
      "Formas de pagamento",
      "Painel inicial",
      "OABs e publicações judiciais",
      "Monitoramento jurídico",
      "Integrações",
      "Marketplace",
      "Aprendizado",
    ]);
  });

  it("Google Agenda, WhatsApp e Meta Ads ficam dentro de Integrações", () => {
    expect(INTEGRATION_ITEMS.map((i) => i.titulo)).toEqual([
      "Google Agenda",
      "WhatsApp",
      "Meta Ads",
    ]);
    expect(SETTINGS_ITEMS.map((i) => i.slug)).not.toContain("google-agenda");
    expect(findSettingsItem("integracoes")?.kind).toBe("pagina");
    expect(findSettingsItem("marketplace")?.kind).toBe("pagina");
    expect(MARKETPLACE_MODULES.map((item) => item.titulo)).toEqual([
      "Essencial",
      "Processos",
      "Documentos",
      "Honorários",
      "Monitoramento jurídico",
    ]);
    expect(sectionSlugs()).not.toContain("marketplace");
  });

  it("slugs únicos e só em minúsculas com hífen", () => {
    const slugs = [...SETTINGS_ITEMS, ...INTEGRATION_ITEMS].map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("todo tom existe e nenhum é vermelho", () => {
    for (const item of [...SETTINGS_ITEMS, ...INTEGRATION_ITEMS]) {
      expect(SETTINGS_TONES[item.tom]).toBeTruthy();
    }
    expect(Object.values(SETTINGS_TONES).join(" ")).not.toMatch(/red/);
  });

  it("a rota dinâmica atende só as seções (páginas próprias e Em breve ficam fora)", () => {
    const sections = sectionSlugs();
    expect(sections).not.toContain("importacao-exportacao");
    expect(sections).not.toContain("parceiros");
    expect(sections).not.toContain("whatsapp");
    expect(sections).not.toContain("meta-ads");
    expect(sections).toContain("tags");
    expect(sections).toContain("google-agenda");
    expect(findSettingsItem("whatsapp")?.kind).toBe("breve");
    expect(findSettingsItem("meta-ads")?.kind).toBe("breve");
    expect(findSettingsItem("nao-existe")).toBeUndefined();
  });

  it("as quatro listas do sistema têm cartão", () => {
    expect(Object.values(OPTION_SLUGS).sort()).toEqual(
      [...OPTION_KINDS].sort(),
    );
    for (const slug of Object.keys(OPTION_SLUGS)) {
      expect(findSettingsItem(slug)?.kind).toBe("secao");
    }
  });
});
