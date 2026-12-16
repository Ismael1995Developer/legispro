import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { ADULT_DECLARATION_VERSION } from "@/lib/auth/age";
import { completeAdultDeclaration } from "@/lib/auth/adult-declaration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    // Feature-074: opcional. Informada, vale a regra completa (menor suspende).
    birthDate: z.string().max(10).optional(),
    adultDeclaration: z.literal(true, {
      message: "Confirme que tem 18 anos ou mais e que conhece o ECA Digital.",
    }),
    adultDeclarationVersion: z.literal(ADULT_DECLARATION_VERSION, {
      message: "A declaração mudou. Atualize a página e confirme de novo.",
    }),
  })
  .strict();

/**
 * POST /api/painel/perfil/maioridade — Feature-049 (ECA Digital): quem já
 * tinha conta declara maioridade; a data de nascimento é opcional
 * (Feature-074). Usa só
 * `requireAuth()` (os guards de negócio barram quem está pendente).
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const result = await completeAdultDeclaration({
      userId: user.id,
      birthDate: parsed.data.birthDate,
      now: new Date(),
    });
    switch (result.outcome) {
      case "declared":
      case "already_declared":
        return NextResponse.json({ ok: true });
      case "blocked":
        return NextResponse.json(
          { error: result.message, blocked: true },
          { status: 403 },
        );
      case "conflict":
        return NextResponse.json({ error: result.message }, { status: 409 });
      default:
        return NextResponse.json({ error: result.message }, { status: 400 });
    }
  } catch (error) {
    return handleApiError(error);
  }
}
