import { describe, expect, it } from "vitest";
import {
  inRegistrationPromptWindow,
  registrationPromptNeeded,
} from "./registration-prompt";
import { hasPriorityPrompt } from "@/components/painel/panel-shell-behavior";

const NOW = new Date("2026-12-21T12:00:00Z");
const inHours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

describe("janela do popup dos dados cadastrais (Feature-077)", () => {
  it("3 dias restantes: não abre", () => {
    expect(inRegistrationPromptWindow(inHours(72), NOW)).toBe(false);
  });

  it("48 h ou menos e ainda não vencido: abre", () => {
    expect(inRegistrationPromptWindow(inHours(48), NOW)).toBe(true);
    expect(inRegistrationPromptWindow(inHours(47), NOW)).toBe(true);
    expect(inRegistrationPromptWindow(inHours(0.01), NOW)).toBe(true);
  });

  it("logo acima de 48 h: não abre", () => {
    expect(
      inRegistrationPromptWindow(new Date(inHours(48).getTime() + 1), NOW),
    ).toBe(false);
  });

  it("vencido ou sem teste: não abre", () => {
    expect(inRegistrationPromptWindow(NOW, NOW)).toBe(false);
    expect(inRegistrationPromptWindow(inHours(-1), NOW)).toBe(false);
    expect(inRegistrationPromptWindow(null, NOW)).toBe(false);
  });

  it("só conta do Google com dados faltando", () => {
    expect(
      registrationPromptNeeded({ signupVia: "google", profileComplete: false }),
    ).toBe(true);
    expect(
      registrationPromptNeeded({ signupVia: "google", profileComplete: true }),
    ).toBe(false);
    expect(
      registrationPromptNeeded({
        signupVia: "password",
        profileComplete: false,
      }),
    ).toBe(false);
    expect(
      registrationPromptNeeded({ signupVia: null, profileComplete: false }),
    ).toBe(false);
  });

  it("a marca do popup segura o lembrete da data de nascimento", () => {
    const withMark = { querySelector: () => ({}) as Element };
    const without = { querySelector: () => null };
    expect(hasPriorityPrompt(withMark)).toBe(true);
    expect(hasPriorityPrompt(without)).toBe(false);
  });
});
