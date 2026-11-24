import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchNotifications,
  postNotificationAction,
} from "@/lib/ia/leadforge-client";
import { notificacoesRoute } from "@/lib/ia/notificacoes-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODOS = ["lista", "contagem", "preferencias"];

/** GET — lista, contagem ou preferências da pessoa logada (Feature-053.4). */
export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const params: Record<string, string> = {};
  const modo = q.get("modo") ?? "lista";
  if (!MODOS.includes(modo)) {
    return Promise.resolve(
      NextResponse.json({ error: "modo inválido" }, { status: 400 }),
    );
  }
  params.modo = modo;
  for (const key of ["categoria", "arquivadas", "limite"]) {
    const value = q.get(key);
    if (value) params[key] = value;
  }
  return notificacoesRoute((config, slug, subject) =>
    fetchNotifications(config, slug, subject, params),
  );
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

/** POST — ler, arquivar, ler todas ou preferência; a LeadForge valida de novo. */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
  }
  return notificacoesRoute((config, slug, subject) =>
    postNotificationAction(config, slug, subject, parsed.data),
  );
}
