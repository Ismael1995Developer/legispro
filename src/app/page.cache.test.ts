import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_PAGE_REVALIDATE_SECONDS } from "@/lib/landing/public-cache";

const source = readFileSync(resolve("src/app/page.tsx"), "utf8");

describe("home em cache", () => {
  it("revalida a cada 5 minutos e não lê visitante no servidor", () => {
    expect(PUBLIC_PAGE_REVALIDATE_SECONDS).toBe(300);
    expect(source).toContain("export const revalidate = 300");
    expect(source).not.toContain("force-dynamic");
    expect(source).not.toMatch(/cookies\s*\(/);
    expect(source).not.toMatch(/headers\s*\(/);
    expect(source).not.toContain("searchParams");
    expect(source).toContain("fetchLandingOffer(pageFetch)");
    expect(source).toContain("next: { revalidate: 300 }");
    expect(source).not.toContain("fetchPublicWaitlist");
    expect(source).not.toContain("MetaPixelNoscript");
    expect(source).not.toContain("GoogleTagNoscript");
    expect(source).toContain("initial={null}");
  });
});
