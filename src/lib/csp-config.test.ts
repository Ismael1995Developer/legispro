import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

/** Feature-033.D4: o beacon do Cloudflare Insights e o Pixel da Meta (só landing) não podem ser bloqueados pela CSP. */
describe("CSP do app (next.config)", () => {
  it("libera só os dois hosts do Cloudflare Insights, sem curinga nem unsafe-eval em produção", async () => {
    const rules = await nextConfig.headers!();
    const csp = rules
      .flatMap((rule) => rule.headers)
      .find((header) => header.key === "Content-Security-Policy")!.value;
    const directive = (name: string) =>
      csp
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${name} `)) ?? "";
    expect(directive("script-src")).toContain(
      "https://static.cloudflareinsights.com",
    );
    expect(directive("connect-src")).toContain(
      "https://cloudflareinsights.com",
    );
    // Feature-051: o widget do Turnstile (script + iframe) não pode ser bloqueado.
    expect(directive("script-src")).toContain(
      "https://challenges.cloudflare.com",
    );
    expect(directive("frame-src")).toContain(
      "https://challenges.cloudflare.com",
    );
    expect(directive("script-src")).toContain("https://connect.facebook.net");
    expect(directive("connect-src")).toContain("https://connect.facebook.net");
    expect(directive("connect-src")).toContain("https://www.facebook.com");
    expect(directive("script-src")).toContain(
      "https://www.googletagmanager.com",
    );
    expect(directive("script-src")).toContain(
      "https://www.google-analytics.com",
    );
    expect(directive("connect-src")).toContain(
      "https://www.googletagmanager.com",
    );
    expect(directive("connect-src")).toContain("https://analytics.google.com");
    // Feature-077: busca do endereço pelo CEP (cadastro de cliente,
    // atendimento e dados cadastrais do titular) roda no navegador.
    expect(directive("connect-src")).toContain("https://viacep.com.br");
    expect(directive("frame-src")).toContain(
      "https://www.googletagmanager.com",
    );
    expect(directive("script-src")).not.toMatch(/\*|https:(?!\/\/)/);
    expect(directive("connect-src")).not.toContain("*");
    expect(directive("script-src")).not.toContain("unsafe-eval");
    expect(directive("default-src")).toBe("default-src 'self'");
  });
});
