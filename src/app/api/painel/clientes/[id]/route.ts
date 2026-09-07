import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getClient,
  updateClient,
  deleteClient,
} from "@/lib/clientes/client-repository";
import { updateClientSchema } from "@/lib/clientes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/clientes/[id] — detalhe do cliente. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("clients", "VIEW");
    const { id } = await params;
    const client = await getClient(parsePositiveId(id, "Cliente"));
    if (!client) {
      return NextResponse.json(
        { error: "Cliente não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ client });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/clientes/[id] — atualiza (inclui inativar/reativar via isActive). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requirePermission("clients", "EDIT");
    const { id } = await params;
    const body = await req.json();

    const parsed = updateClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const client = await updateClient(
      parsePositiveId(id, "Cliente"),
      parsed.data,
    );
    return NextResponse.json({ client });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/clientes/[id] — exclusão definitiva (requer clients:DELETE). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("clients", "DELETE");
    const { id } = await params;
    await deleteClient(parsePositiveId(id, "Cliente"), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
