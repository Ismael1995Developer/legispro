import { NextResponse } from "next/server";
import { AuthError } from "@/lib/auth";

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
  console.error("[API]", error);
  return NextResponse.json(
    { error: "Erro interno do servidor" },
    { status: 500 },
  );
}
