/**
 * Chave de idempotência de criação (uma por tentativa no formulário).
 * Repetir a mesma chave devolve o registro já criado, nunca cria outro; o
 * UNIQUE (tenantId, requestKey) do banco é a garantia contra corrida.
 * Arquivo sem dependência de servidor: o formulário usa `newRequestKey`.
 */
import { z } from "zod";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

export const requestKeyField = z.preprocess(
  emptyToUndef,
  z
    .string()
    .trim()
    .min(16)
    .max(100)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
);

/** getRandomValues (e não randomUUID) também funciona fora de HTTPS. */
export function newRequestKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** P2002 do Prisma no índice que contém `requestKey`. */
export function isRequestKeyConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { code, meta } = error as {
    code?: unknown;
    meta?: { target?: unknown };
  };
  return (
    code === "P2002" &&
    JSON.stringify(meta?.target ?? "").includes("requestKey")
  );
}
