import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupportContext, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  answerBirthDatePrompt,
  birthDatePromptDue,
  markBirthDatePromptShown,
  reserveBirthDatePrompt,
} from "@/lib/auth/birth-date-prompt-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Um ramo por `op` (o discriminatedUnion recusa `op` repetido). "salvar"
// exige a data; os outros não a aceitam.
const bodySchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("reservar") }).strict(),
  z.object({ op: z.literal("exibido"), token: z.string().max(64) }).strict(),
  z
    .object({
      op: z.literal("responder"),
      acao: z.enum(["depois", "recusar", "salvar"]),
      data: z.string().max(10).optional(),
    })
    .strict(),
]);

function validAnswer(body: { acao: string; data?: string }): boolean {
  return body.acao === "salvar"
    ? typeof body.data === "string"
    : body.data === undefined;
}

async function viewer() {
  const user = await requireAuth();
  return { userId: user.id, support: Boolean(await getSupportContext()) };
}

/**
 * Feature-074 (LeadForge): lembrete opcional da data de nascimento.
 * GET só lê (não consome nada). POST `reservar` (2 min, uma aba só),
 * `exibido` (conta a exibição quando a janela ficou visível) e `responder`
 * (`depois`, `recusar` ou `salvar`). Relógio do servidor. Sem log da data
 * nem da resposta.
 */
export async function GET() {
  try {
    const v = await viewer();
    return NextResponse.json({ due: await birthDatePromptDue(v, new Date()) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const v = await viewer();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const now = new Date();
    const body = parsed.data;
    if (body.op === "responder" && !validAnswer(body)) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    if (body.op === "reservar") {
      return NextResponse.json({ token: await reserveBirthDatePrompt(v, now) });
    }
    if (body.op === "exibido") {
      return NextResponse.json({
        counted: await markBirthDatePromptShown(v, body.token, now),
      });
    }
    const result = await answerBirthDatePrompt(
      v,
      body.acao === "salvar"
        ? { acao: "salvar", data: body.data ?? "" }
        : { acao: body.acao },
      now,
    );
    switch (result.outcome) {
      case "blocked":
        return NextResponse.json(
          { error: result.message, blocked: true },
          { status: 403 },
        );
      case "conflict":
        return NextResponse.json({ error: result.message }, { status: 409 });
      case "invalid":
        return NextResponse.json({ error: result.message }, { status: 400 });
      default:
        return NextResponse.json({ ok: true, outcome: result.outcome });
    }
  } catch (error) {
    return handleApiError(error);
  }
}
