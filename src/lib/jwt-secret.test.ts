import { describe, it, expect, afterEach } from "vitest";

const ORIGINAL_SECRET = process.env.JWT_SECRET;

describe("getJwtSecret — BUG-002 (sem fallback hardcoded)", () => {
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  });

  it("devolve o valor da env quando presente", async () => {
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const { getJwtSecret } = await import("./jwt-secret");
    expect(getJwtSecret()).toBe("segredo-de-teste-32-bytes-ou-mais");
  });

  it("lança erro quando a env está ausente — nunca cai num valor hardcoded conhecido", async () => {
    delete process.env.JWT_SECRET;
    const { getJwtSecret } = await import("./jwt-secret");
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
  });

  it("lança erro quando a env é string vazia", async () => {
    process.env.JWT_SECRET = "";
    const { getJwtSecret } = await import("./jwt-secret");
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
  });
});
