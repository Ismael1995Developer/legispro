import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupportContext, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { saveOwnBirthDate } from "@/lib/auth/adult-declaration";
import { closeBirthDatePrompt } from "@/lib/auth/birth-date-prompt-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    birthDate: z.string({ message: "Informe a data de nascimento." }).max(10),
  })
  .strict();

/**
 * Feature-074 (LeadForge): data de nascimento OPCIONAL da própria pessoa.
 * GET mostra a registrada (só para ela). POST grava se ainda não houver; a
 * registrada não é trocada (Feature-049, regra 10). Menor de 18: suspensão,
 * como na declaração. Sem log nem auditoria da data.
 */
export async function GET() {
  try {
    const auth = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: { birthDate: true },
    });
    return NextResponse.json({
      birthDate: user?.birthDate
        ? user.birthDate.toISOString().slice(0, 10)
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth();
    if (await getSupportContext()) {
      return NextResponse.json(
        { error: "Indisponível no modo suporte." },
        { status: 403 },
      );
    }
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const now = new Date();
    const result = await saveOwnBirthDate({
      userId: auth.id,
      birthDate: parsed.data.birthDate,
      now,
    });
    switch (result.outcome) {
      case "saved":
        await closeBirthDatePrompt(auth.id, "saved", now);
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
