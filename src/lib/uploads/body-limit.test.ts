import { describe, expect, it } from "vitest";
import { rejectOversizedUpload } from "./body-limit";

const req = (contentLength?: string) =>
  new Request("https://app.test/upload", {
    method: "POST",
    headers: contentLength ? { "content-length": contentLength } : {},
  });

describe("rejectOversizedUpload (Feature-031.7)", () => {
  const MAX = 5 * 1024 * 1024;

  it("corpo declarado muito acima do limite → 413 sem ler o corpo", async () => {
    const res = rejectOversizedUpload(
      req(String(500 * 1024 * 1024)),
      MAX,
      "grande",
    );
    expect(res?.status).toBe(413);
    expect(await res?.json()).toEqual({ error: "grande" });
  });

  it("dentro do limite (com a folga do multipart) segue", () => {
    expect(rejectOversizedUpload(req(String(MAX)), MAX, "x")).toBeNull();
    expect(rejectOversizedUpload(req(String(MAX + 1024)), MAX, "x")).toBeNull();
  });

  it("sem Content-Length ou inválido: não barra aqui (o limite fica com o proxy)", () => {
    expect(rejectOversizedUpload(req(), MAX, "x")).toBeNull();
    expect(rejectOversizedUpload(req("abc"), MAX, "x")).toBeNull();
  });
});
