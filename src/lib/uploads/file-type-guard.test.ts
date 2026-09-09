import { describe, expect, it } from "vitest";
import {
  checkAllowedFileType,
  detectRealFileType,
  IMAGE_UPLOAD_ALLOWLIST,
} from "./file-type-guard";

// Assinaturas binárias mínimas reais (magic bytes) — `file-type` identifica
// pelo cabeçalho, não precisa do arquivo completo/válido. PNG precisa do
// chunk IHDR além dos 8 bytes de assinatura (só a assinatura não basta) —
// este é um PNG 1x1 transparente real, mínimo, válido.
const PNG_SIGNATURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PDF_SIGNATURE = Buffer.from("%PDF-1.7\n", "ascii");
const PLAIN_TEXT = Buffer.from(
  "isto e so um arquivo de texto, sem assinatura binaria nenhuma",
  "ascii",
);

describe("detectRealFileType", () => {
  it("identifica PNG pelos bytes reais", async () => {
    const result = await detectRealFileType(PNG_SIGNATURE);
    expect(result).toEqual({ ext: "png", mime: "image/png" });
  });

  it("identifica JPEG pelos bytes reais", async () => {
    const result = await detectRealFileType(JPEG_SIGNATURE);
    expect(result?.mime).toBe("image/jpeg");
  });

  it("identifica PDF pelos bytes reais (fora da allowlist de imagem)", async () => {
    const result = await detectRealFileType(PDF_SIGNATURE);
    expect(result?.mime).toBe("application/pdf");
  });

  it("retorna null para conteúdo sem assinatura conhecida (texto puro)", async () => {
    const result = await detectRealFileType(PLAIN_TEXT);
    expect(result).toBeNull();
  });
});

describe("checkAllowedFileType — arquivo válido", () => {
  it("aceita PNG real dentro da allowlist de imagem", async () => {
    const result = await checkAllowedFileType(
      PNG_SIGNATURE,
      IMAGE_UPLOAD_ALLOWLIST,
    );
    expect(result.ok).toBe(true);
    expect(result.detected?.mime).toBe("image/png");
  });
});

describe("checkAllowedFileType — extensão/Content-Type forjado", () => {
  it("rejeita um PDF cujo conteúdo real não é imagem, mesmo que o chamador afirme que é (simula Content-Type mentiroso do browser)", async () => {
    // O ponto do teste: NUNCA olhamos para um "Content-Type" alegado — só
    // para os bytes reais. Um PDF com qualquer nome/extensão/Content-Type
    // continua sendo detectado como PDF e rejeitado pela allowlist de imagem.
    const result = await checkAllowedFileType(
      PDF_SIGNATURE,
      IMAGE_UPLOAD_ALLOWLIST,
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected ok:false");
    expect(result.reason).toBe("not-allowed");
    expect(result.detected?.mime).toBe("application/pdf");
  });
});

describe("checkAllowedFileType — tipo desconhecido", () => {
  it("rejeita conteúdo sem assinatura binária reconhecível", async () => {
    const result = await checkAllowedFileType(
      PLAIN_TEXT,
      IMAGE_UPLOAD_ALLOWLIST,
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected ok:false");
    expect(result.reason).toBe("unknown-type");
    expect(result.detected).toBeNull();
  });

  it("rejeita buffer vazio sem lançar exceção", async () => {
    const result = await checkAllowedFileType(
      Buffer.alloc(0),
      IMAGE_UPLOAD_ALLOWLIST,
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected ok:false");
    expect(result.reason).toBe("unknown-type");
  });
});

describe("checkAllowedFileType — zero vazamento de conteúdo", () => {
  it("o resultado nunca inclui os bytes originais, só metadados de tipo", async () => {
    const result = await checkAllowedFileType(
      PNG_SIGNATURE,
      IMAGE_UPLOAD_ALLOWLIST,
    );
    const serialized = JSON.stringify(result);
    // Garante que nenhum byte bruto do arquivo vaza para fora do resultado
    // (ex.: por engano incluir o buffer inteiro em vez de só ext/mime).
    expect(serialized).not.toContain(PNG_SIGNATURE.toString("base64"));
    expect(Object.keys(result.detected ?? {}).sort()).toEqual([
      "ext",
      "mime",
    ]);
  });
});
