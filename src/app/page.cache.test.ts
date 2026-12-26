import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_PAGES } from "@/lib/landing/public-pages";
import { PUBLIC_PAGE_REVALIDATE_SECONDS } from "@/lib/landing/public-cache";

const source = readFileSync(resolve("src/app/page.tsx"), "utf8");
const pageOffer = readFileSync(
  resolve("src/lib/landing/page-offer.ts"),
  "utf8",
);

describe("home em cache", () => {
  it("revalida a cada 5 minutos e não lê visitante no servidor", () => {
    expect(PUBLIC_PAGE_REVALIDATE_SECONDS).toBe(300);
    expect(source).toContain("export const revalidate = 300");
    expect(source).not.toContain("force-dynamic");
    expect(source).not.toMatch(/cookies\s*\(/);
    expect(source).not.toMatch(/headers\s*\(/);
    expect(source).not.toContain("searchParams");
    expect(source).toContain("fetchPageOffer()");
    expect(pageOffer).toContain("fetchLandingOffer(pageFetch)");
    expect(pageOffer).toContain("next: { revalidate: 300 }");
    expect(source).not.toContain("fetchPublicWaitlist");
    expect(source).not.toContain("MetaPixelNoscript");
    expect(source).not.toContain("GoogleTagNoscript");
    expect(source).toContain("initial={null}");
  });

  it("as páginas de funcionalidade usam o mesmo prazo", () => {
    for (const path of PUBLIC_PAGES) {
      const page = readFileSync(resolve(`src/app${path}/page.tsx`), "utf8");
      expect(page).toContain("export const revalidate = 300");
    }
  });
});
