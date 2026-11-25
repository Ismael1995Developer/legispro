import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANONICAL_SENTENCE,
  FAQ,
  SEO_TITLE,
} from "@/components/landing/content";
import { buildLandingJsonLd } from "@/lib/landing/json-ld";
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

  it("sitemap só com a raiz, sem /login e sem lastmod falso", () => {
    const entries = sitemap();
    expect(entries).toHaveLength(1);
    expect(new URL(entries[0].url).pathname).toBe("/");
    expect(entries[0]).not.toHaveProperty("lastModified");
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

  it("frase canônica igual na descrição do JSON-LD, no llms.txt e no 1º item do FAQ", async () => {
    const graph = JSON.parse(buildLandingJsonLd("https://x.test", null))[
      "@graph"
    ];
    const software = graph.find(
      (n: { "@type": string }) => n["@type"] === "SoftwareApplication",
    );
    expect(software.description).toBe(CANONICAL_SENTENCE);
    expect(FAQ[0].a).toBe(CANONICAL_SENTENCE);
    const res = llms();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toContain(`> ${CANONICAL_SENTENCE}`);
  });

  it("JSON-LD tem Organization, WebSite, SoftwareApplication e FAQPage idêntico ao FAQ visível", () => {
    const graph = JSON.parse(buildLandingJsonLd("https://x.test", null))[
      "@graph"
    ];
    expect(graph.map((n: { "@type": string }) => n["@type"])).toEqual([
      "Organization",
      "WebSite",
      "SoftwareApplication",
      "FAQPage",
    ]);
    const faq = graph[3].mainEntity as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    expect(faq.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      FAQ.map((i) => [i.q, i.a]),
    );
  });

  it("JSON-LD escapa <, > e &", () => {
    const json = buildLandingJsonLd("https://x.test/<b>&", null);
    expect(json).not.toMatch(/[<>&]/);
  });
});
