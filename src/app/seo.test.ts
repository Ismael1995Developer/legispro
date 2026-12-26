import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CANONICAL_SENTENCE, SEO_TITLE } from "@/components/landing/content";
import { FEATURE_PAGES } from "@/components/landing/feature-pages";
import { featureMetadata } from "@/components/landing/FeaturePage";
import { buildFeatureJsonLd, buildLandingJsonLd } from "@/lib/landing/json-ld";
import { PUBLIC_PAGES } from "@/lib/landing/public-pages";
import sitemap from "./sitemap";
import { GET as llms } from "./llms.txt/route";

const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "meta-externalagent",
  "DuckAssistBot",
];

describe("SEO da landing", () => {
  it("título e descrição dentro dos limites do checklist", () => {
    expect(SEO_TITLE.length).toBeGreaterThanOrEqual(10);
    expect(SEO_TITLE.length).toBeLessThanOrEqual(60);
    expect(CANONICAL_SENTENCE.length).toBeGreaterThanOrEqual(70);
    expect(CANONICAL_SENTENCE.length).toBeLessThanOrEqual(160);
  });

  it("sitemap com as páginas públicas, sem /login e sem lastmod falso", () => {
    const entries = sitemap();
    expect(entries.map((entry) => new URL(entry.url).pathname)).toEqual([
      "/",
      "/funcionalidades/monitoramento-publicacoes-oab",
      "/funcionalidades/controle-de-prazos-juridicos",
      "/para-advogados-autonomos",
    ]);
    for (const entry of entries)
      expect(entry).not.toHaveProperty("lastModified");
  });

  it("páginas de funcionalidade: metadados próprios, canonical e JSON-LD", () => {
    expect(FEATURE_PAGES.map((page) => page.path)).toEqual(
      PUBLIC_PAGES.filter((path) => path !== "/"),
    );
    for (const page of FEATURE_PAGES) {
      expect(page.seoTitle.length, page.path).toBeLessThanOrEqual(60);
      expect(page.description.length, page.path).toBeGreaterThanOrEqual(70);
      expect(page.description.length, page.path).toBeLessThanOrEqual(160);
      const meta = featureMetadata(page);
      expect(meta.alternates?.canonical).toBe(page.path);
      expect(meta.robots).toEqual({ index: true, follow: true });
      const json = buildFeatureJsonLd("https://x.test", page);
      expect(json).not.toMatch(/[<>&]/);
      const graph = JSON.parse(json)["@graph"];
      expect(graph.map((n: { "@type": string }) => n["@type"])).toEqual([
        "WebPage",
        "BreadcrumbList",
        "FAQPage",
      ]);
      expect(graph[0].url).toBe(`https://x.test${page.path}`);
    }
  });

  it("llms.txt não cita a lista de espera fechada e aponta as páginas", async () => {
    const text = await llms().text();
    expect(text).not.toMatch(/lista[- ]de[- ]espera|lista-espera|SIJ/i);
    expect(text).toContain("não pede cartão");
    for (const page of FEATURE_PAGES) expect(text).toContain(page.path);
  });

  it("robots libera os 14 robôs de IA e repete os Disallow do *", () => {
    const robots = readFileSync(
      resolve(process.cwd(), "public/robots.txt"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    for (const bot of AI_BOTS) {
      const group = robots
        .split("\n\n")
        .find((g) => g.includes(`User-agent: ${bot}\n`));
      expect(group, bot).toBeDefined();
      expect(group).toContain("Allow: /");
      expect(group).toContain("Disallow: /painel/");
    }
    expect(robots).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
  });

  it("frase canônica igual na descrição do JSON-LD e no llms.txt", async () => {
    const graph = JSON.parse(buildLandingJsonLd("https://x.test", null))[
      "@graph"
    ];
    const software = graph.find(
      (n: { "@type": string }) => n["@type"] === "SoftwareApplication",
    );
    expect(software.description).toBe(CANONICAL_SENTENCE);
    const res = llms();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toContain(`> ${CANONICAL_SENTENCE}`);
  });

  it("JSON-LD tem Organization, WebSite e SoftwareApplication", () => {
    const graph = JSON.parse(buildLandingJsonLd("https://x.test", null))[
      "@graph"
    ];
    expect(graph.map((n: { "@type": string }) => n["@type"])).toEqual([
      "Organization",
      "WebSite",
      "SoftwareApplication",
      "FAQPage",
    ]);
  });

  it("JSON-LD escapa <, > e &", () => {
    const json = buildLandingJsonLd("https://x.test/<b>&", null);
    expect(json).not.toMatch(/[<>&]/);
  });
});
