/**
 * Ponte LeadForge → LegisPro, v1 (docs/monitoramento-juridico/LEADFORGE-CONTRACT.md).
 *
 * GET /api/platform/sij/v1/activation-requests?status=OPEN&operation=DEACTIVATE
 *     &updatedSince=<ISO> (reconciliação: só o que mudou desde então)
 * `x-platform-secret`. Só escritório (slug), OAB, estados, prazo e datas.
 */
import { NextRequest, NextResponse } from "next/server";
import { platformGuard } from "@/lib/sij/platform-auth";
import { listActivationsForPlatform } from "@/lib/sij/activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = new Set(["OPEN", "ACTIVATED", "DONE", "CANCELLED", "FAILED"]);
const OPERATIONS = new Set(["ACTIVATE", "DEACTIVATE"]);

export async function GET(request: NextRequest) {
  const denied = platformGuard(request);
  if (denied) return denied;
  const params = request.nextUrl.searchParams;
  const status = params.get("status") ?? undefined;
  const operation = params.get("operation") ?? undefined;
  const since = params.get("updatedSince");
  const updatedSince = since ? new Date(since) : undefined;
  if (
    (operation && !OPERATIONS.has(operation)) ||
    (updatedSince && Number.isNaN(updatedSince.getTime()))
  ) {
    return NextResponse.json(
      { ok: false, error: "INVALID_FILTER" },
      { status: 400 },
    );
  }
  if (status && !STATUSES.has(status)) {
    return NextResponse.json(
      { ok: false, error: "INVALID_STATUS" },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json({
      ok: true,
      version: 1,
      requests: await listActivationsForPlatform({
        status,
        operation,
        updatedSince,
      }),
    });
  } catch (error) {
    console.error("[platform/sij/v1] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
