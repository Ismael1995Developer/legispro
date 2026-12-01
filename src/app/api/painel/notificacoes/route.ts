import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { centralGet, centralPost } from "@/lib/notificacoes/central";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  modo: z.enum(["lista", "contagem", "preferencias"]).default("lista"),
  categoria: z
    .string()
    .regex(/^[A-Z_]{1,20}$/)
    .optional(),
  arquivadas: z.enum(["1"]).optional(),
  limite: z.coerce.number().int().min(1).max(100).optional(),
});

/**
 * GET — lista, contagem ou preferências da pessoa logada (Feature-053.4).
 * Etapa 3C (A5): inclui os avisos jurídicos do LegisPro, para qualquer pessoa
 * do escritório; os da LeadForge seguem só para administrador.
 */
export function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams),
  );
  if (!parsed.success) {
    return Promise.resolve(
      NextResponse.json({ error: "modo inválido" }, { status: 400 }),
    );
  }
  const { modo, categoria, arquivadas, limite } = parsed.data;
  return centralGet({
    modo,
    categoria,
    arquivadas: arquivadas === "1",
    limite,
  });
}

const bodySchema = z.discriminatedUnion("acao", [
  z
    .object({
      acao: z.enum(["ler", "arquivar"]),
      id: z.string().min(1).max(40),
    })
    .strict(),
  z.object({ acao: z.literal("ler-todas") }).strict(),
  z
    .object({
      acao: z.literal("preferencia"),
      preferencia: z
        .object({ category: z.string().max(20), enabled: z.boolean() })
        .strict(),
    })
    .strict(),
]);

/** POST — ler, arquivar, ler todas ou preferência; a LeadForge valida de novo
 * as suas, e o LegisPro só mexe nos avisos da própria pessoa. */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
  }
  return centralPost(parsed.data);
}
