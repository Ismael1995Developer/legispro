import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const STATUSES = ["NOVO", "CONFIRMADO", "CONCLUIDO", "CANCELADO"];

/** Atualiza o status de um agendamento (qualquer usuário autenticado do painel). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const numId = Number(id);

    const body = await req.json();
    const status = String(body.status ?? "").toUpperCase();
    if (!STATUSES.includes(status)) {
      return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    }

    const booking = await prisma.booking.update({
      where: { id: numId },
      data: { status },
    });

    return NextResponse.json({ booking });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclui um agendamento. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    await prisma.booking.delete({ where: { id: Number(id) } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
