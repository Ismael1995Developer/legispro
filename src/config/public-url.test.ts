import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEV_PUBLIC_URL,
  PRODUCTION_PUBLIC_URL,
  isLoopbackPublicUrl,
  resolvePublicUrl,
} from "./public-url";

const ROOT = resolve(__dirname, "../..");

describe("resolvePublicUrl", () => {
  it("em desenvolvimento, o fallback é localhost", () => {
    expect(resolvePublicUrl({ NODE_ENV: "development" })).toBe(DEV_PUBLIC_URL);
  });

  it("em produção, o fallback é o domínio público (nunca loopback)", () => {
    expect(resolvePublicUrl({ NODE_ENV: "production" })).toBe(
      PRODUCTION_PUBLIC_URL,
    );
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "http://127.0.0.1",
      }),
    ).toBe(PRODUCTION_PUBLIC_URL);
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      }),
    ).toBe(PRODUCTION_PUBLIC_URL);
  });

  it("APP_URL (runtime) vence NEXT_PUBLIC_SITE_URL (build)", () => {
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        APP_URL: PRODUCTION_PUBLIC_URL,
        NEXT_PUBLIC_SITE_URL: "http://127.0.0.1",
      }),
    ).toBe(PRODUCTION_PUBLIC_URL);
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        APP_URL: "https://staging.example.com",
        NEXT_PUBLIC_SITE_URL: PRODUCTION_PUBLIC_URL,
      }),
    ).toBe("https://staging.example.com");
  });

  it("remove a barra final e ignora URL inválida", () => {
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        APP_URL: `${PRODUCTION_PUBLIC_URL}/`,
      }),
    ).toBe(PRODUCTION_PUBLIC_URL);
    expect(
      resolvePublicUrl({
        NODE_ENV: "production",
        APP_URL: "not-a-url",
        NEXT_PUBLIC_SITE_URL: PRODUCTION_PUBLIC_URL,
      }),
    ).toBe(PRODUCTION_PUBLIC_URL);
  });

  it("em desenvolvimento, aceita localhost explícito", () => {
    expect(
      resolvePublicUrl({
        NODE_ENV: "development",
        NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3002",
      }),
    ).toBe("http://127.0.0.1:3002");
  });
});

describe("isLoopbackPublicUrl", () => {
  it("reconhece localhost e 127.0.0.1", () => {
    expect(isLoopbackPublicUrl("http://127.0.0.1")).toBe(true);
    expect(isLoopbackPublicUrl("http://localhost:3000")).toBe(true);
    expect(isLoopbackPublicUrl(PRODUCTION_PUBLIC_URL)).toBe(false);
  });
});

describe("padrões de build não deixam 127.0.0.1", () => {
  it("Dockerfile ARG tem o domínio de produção", () => {
    const dockerfile = readFileSync(resolve(ROOT, "Dockerfile"), "utf8");
    expect(dockerfile).toMatch(
      /ARG NEXT_PUBLIC_SITE_URL=https:\/\/legispro\.leadforgedigital\.com\.br/,
    );
    expect(dockerfile).toMatch(
      /ARG NEXT_PUBLIC_API_URL=https:\/\/legispro\.leadforgedigital\.com\.br/,
    );
  });

  it("next-sitemap usa a mesma regra de produção", () => {
    const sitemap = readFileSync(
      resolve(ROOT, "next-sitemap.config.js"),
      "utf8",
    );
    expect(sitemap).toContain(PRODUCTION_PUBLIC_URL);
    expect(sitemap).toMatch(/NODE_ENV === ["']production["']/);
  });
});
