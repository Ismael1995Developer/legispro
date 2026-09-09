import { NextResponse } from "next/server";
import { AuthError } from "@/lib/auth";
import { createLogger } from "@/lib/logging/logger";

// OSS-A3 — ponto único e bem definido de adoção do logger estruturado:
// só o ramo de erro genuinamente inesperado (nem AuthError, nem erro de
// domínio com status conhecido) — os outros dois ramos já respondem com
// status apropriado, sem precisar de log de servidor. Redaction (camada
// dupla, ver src/lib/logging) cobre qualquer campo sensível que por acaso
// esteja no objeto de erro.
const apiLogger = createLogger({ route: "handleApiError" });

export class ApiInputError extends Error {
  status = 400;
}

export function parsePositiveId(value: string, label = "ID"): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiInputError(`${label} inválido`);
  }
  return id;
}

/** Converte erros (inclusive AuthError) em respostas JSON consistentes. */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  // Erros de domínio que carregam um status HTTP (ex.: NotFoundError → 404).
  if (error instanceof Error) {
    const status = (error as Error & { status?: unknown }).status;
    if (typeof status === "number") {
      return NextResponse.json({ error: error.message }, { status });
    }
  }
  apiLogger.error("Erro não tratado em API route", { err: error });
  return NextResponse.json(
    { error: "Erro interno do servidor" },
    { status: 500 },
  );
}
