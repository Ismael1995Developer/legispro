/**
 * GET /api/platform/sij/v1/activation-requests/:id — status de um pedido
 * (`x-platform-secret`). Mesmos campos da lista.
 */
import { NextResponse } from "next/server";
import { platformGuard } from "@/lib/sij/platform-auth";
import { listActivationsForPlatform } from "@/lib/sij/activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = platformGuard(request);
  if (denied) return denied;
  const id = Number((await context.params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { ok: false, error: "INVALID_ID" },
      { status: 400 },
    );
  }
  const [found] = await listActivationsForPlatform({ id });
  if (!found) {
    return NextResponse.json(
      { ok: false, error: "NOT_FOUND" },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true, version: 1, request: found });
}
