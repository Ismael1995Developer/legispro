import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { agreementScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { createAgreement, listAgreements } from "@/lib/acordos/repository";
import {
  agreementFiltersSchema,
  createAgreementSchema,
} from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, scope } = await requirePermission("agreements", "VIEW");
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = agreementFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    return NextResponse.json(
      await listAgreements(
        parsed.data,
        agreementScopeWhere(scope, { userId: user.id, departmentPeerIds }),
      ),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("agreements", "CREATE");
    const parsed = createAgreementSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const agreement = await createAgreement(parsed.data, user.id);
    return NextResponse.json({ agreement }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
