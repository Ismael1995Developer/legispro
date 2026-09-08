import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAttendance, deleteAttendance } from "@/lib/atendimentos/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/atendimentos/[id] — um atendimento (com respostas). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("attendances", "VIEW");
    const { id } = await params;
    const attendance = await getAttendance(Number(id));
    if (!attendance) {
      return NextResponse.json(
        { error: "Atendimento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ attendance });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/painel/atendimentos/[id] — exclui o registro.
 *
 * Antes exigia `requireAdmin()` (só ADMIN legado). Rodada RBAC AÇÃO+ESCOPO:
 * ação DELETE foi adicionada ao catálogo para `attendances` — migrado para
 * `requirePermission`, mesmo padrão de VIEW/CREATE acima. `Attendance` não
 * tem campo de responsável real no schema (só `createdById`, que a regra
 * desta rodada proíbe usar como fonte de escopo) — por isso não há checagem
 * de `isOwnerInScope` aqui: quem tiver `attendances:DELETE` concedido exclui
 * qualquer atendimento, independente do escopo configurado no cargo (mesmo
 * comportamento de hoje para os outros módulos ainda sem campo de dono,
 * documentado em docs/FASE_2_CORRECOES.md).
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("attendances", "DELETE");
    const { id } = await params;
    await deleteAttendance(Number(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
