import { NextResponse } from "next/server";

/** Folga para o envelope do multipart (nomes, boundaries, outros campos). */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/**
 * Feature-031.7 — recusa um upload grande demais ANTES de ler o corpo.
 * `await req.formData()` carrega o arquivo inteiro na memória e só depois a
 * rota conferia `file.size`; um corpo gigante estourava a memória do container
 * (512 MB) antes de qualquer checagem. O `Content-Length` declarado barra o
 * caso comum. Sem o cabeçalho (corpo em partes), o limite fica com o proxy
 * (`client_max_body_size`) — esta checagem não finge cobrir isso.
 *
 * Devolve a resposta 413 pronta, ou `null` quando pode seguir.
 */
export function rejectOversizedUpload(
  req: Request,
  maxFileBytes: number,
  message: string,
): NextResponse | null {
  const declared = Number(req.headers.get("content-length"));
  if (
    Number.isFinite(declared) &&
    declared > maxFileBytes + MULTIPART_OVERHEAD_BYTES
  ) {
    return NextResponse.json({ error: message }, { status: 413 });
  }
  return null;
}
