import { describe, expect, it } from "vitest";
import { sectionIdFromHref, urlWithoutHash } from "./anchors";

describe("âncoras da landing", () => {
  it("só reconhece link interno para uma seção", () => {
    expect(sectionIdFromHref("#planos")).toBe("planos");
    expect(sectionIdFromHref("#em-funcionamento")).toBe("em-funcionamento");
    expect(sectionIdFromHref("#")).toBeNull();
    expect(sectionIdFromHref("/painel/login")).toBeNull();
    expect(sectionIdFromHref("https://x.test/#planos")).toBeNull();
    expect(sectionIdFromHref('#a"b')).toBeNull();
    expect(sectionIdFromHref(null)).toBeNull();
  });

  it("tira o fragmento e mantém UTM", () => {
    expect(urlWithoutHash("https://x.test/?utm_source=meta#planos")).toBe(
      "https://x.test/?utm_source=meta",
    );
    expect(urlWithoutHash("https://x.test/")).toBe("https://x.test/");
  });
});
