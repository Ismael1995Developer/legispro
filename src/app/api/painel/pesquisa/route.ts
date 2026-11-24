import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchSurvey, postSurveyAnswer } from "@/lib/ia/leadforge-client";
import { notificacoesRoute } from "@/lib/ia/notificacoes-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — a pesquisa devida agora para a pessoa logada (Feature-054.1). */
export function GET() {
  return notificacoesRoute((config, slug, subject) =>
    fetchSurvey(config, slug, subject),
  );
}

const bodySchema = z
  .object({
    surveyId: z.string().min(1).max(40),
    periodKey: z.string().min(1).max(40),
    score: z.number().int().min(0).max(10),
    comment: z.string().max(500).optional(),
  })
  .strict();

/** POST — a nota; a LeadForge valida de novo (período, escala, duplicidade). */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "dados inválidos" }, { status: 400 });
  }
  return notificacoesRoute((config, slug, subject) =>
    postSurveyAnswer(config, slug, subject, parsed.data),
  );
}
