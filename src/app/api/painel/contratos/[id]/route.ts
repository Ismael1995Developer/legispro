import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getContract, updateContract } from "@/lib/contracts/repository";
import { updateContractSchema } from "@/lib/contracts/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function buildScopeContext(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  return {
    userId,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(userId) : [],
  };
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("contracts", "VIEW");
    const contract = await getContract(
      parsePositiveId((await params).id, "Contrato"),
    );
    if (!contract) {
      return NextResponse.json(
        { error: "Contrato não encontrado" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, contract.responsibleLawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este contrato." },
        { status: 403 },
      );
    }
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Só edita os campos do próprio contrato — nunca re-executa a automação
 * (ver comentário em updateContract). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("contracts", "EDIT");
    const id = parsePositiveId((await params).id, "Contrato");

    const existing = await getContract(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Contrato não encontrado" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este contrato." },
        { status: 403 },
      );
    }

    const parsed = updateContractSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const contract = await updateContract(id, parsed.data, user.id);
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}
