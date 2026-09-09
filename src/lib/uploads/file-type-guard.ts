/**
 * Detecção do tipo REAL de arquivo pelo conteúdo binário (magic bytes), via
 * `file-type` — nunca confiar apenas na extensão do nome ou no
 * `Content-Type`/`file.type` que o browser manda no `FormData` (ambos são
 * só metadado que o cliente escolhe, fácil de forjar). Uso pretendido:
 * pontos de upload bem identificados (ver `docs/legispro/oss/
 * OSS_GROUP_A_ADOPTION.md`), não uma varredura automática de tudo.
 *
 * Fase OSS-A2 — não altera regra jurídica de documentos, não apaga arquivo
 * automaticamente: só classifica e devolve um resultado para o chamador
 * decidir (rejeitar com erro claro é responsabilidade da rota).
 */
import { fileTypeFromBuffer, type FileTypeResult } from "file-type";

export interface AllowedFileType {
  readonly mime: string;
  readonly ext: string;
}

export type FileTypeCheckReason = "unknown-type" | "not-allowed";

/** União discriminada por `ok` — `detected` só é garantidamente não-nulo quando `ok: true`. */
export type FileTypeCheckResult =
  | { readonly ok: true; readonly detected: FileTypeResult }
  | {
      readonly ok: false;
      readonly detected: FileTypeResult | null;
      readonly reason: FileTypeCheckReason;
    };

/** Allowlist para upload de imagem (mesmos formatos já aceitos em `/api/painel/upload`). */
export const IMAGE_UPLOAD_ALLOWLIST: readonly AllowedFileType[] = [
  { mime: "image/jpeg", ext: "jpg" },
  { mime: "image/png", ext: "png" },
  { mime: "image/webp", ext: "webp" },
  { mime: "image/gif", ext: "gif" },
  { mime: "image/avif", ext: "avif" },
];

/** Detecta o tipo real pelos bytes. `null` quando `file-type` não reconhece a assinatura. */
export async function detectRealFileType(
  bytes: Buffer | Uint8Array,
): Promise<FileTypeResult | null> {
  return (await fileTypeFromBuffer(bytes)) ?? null;
}

/**
 * Valida os bytes de um arquivo contra uma allowlist explícita de
 * (mime, extensão) — a extensão do resultado importa tanto quanto o mime
 * porque alguns formatos compartilham container (ex.: `webp`/`avif` dentro
 * de RIFF/ISOBMFF). Nunca lança exceção — devolve um resultado para o
 * chamador decidir como reportar/logar (ver `src/lib/logging`).
 */
export async function checkAllowedFileType(
  bytes: Buffer | Uint8Array,
  allowlist: readonly AllowedFileType[],
): Promise<FileTypeCheckResult> {
  const detected = await detectRealFileType(bytes);
  if (!detected) {
    return { ok: false, detected: null, reason: "unknown-type" };
  }
  const isAllowed = allowlist.some(
    (allowed) => allowed.mime === detected.mime && allowed.ext === detected.ext,
  );
  return isAllowed
    ? { ok: true, detected }
    : { ok: false, detected, reason: "not-allowed" };
}
