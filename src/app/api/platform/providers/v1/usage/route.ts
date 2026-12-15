/**
 * Ponte LeadForge → LegisPro, v1 (docs/monitoramento-juridico/LEADFORGE-CONTRACT.md).
 *
 * GET /api/platform/providers/v1/usage?from=AAAA-MM-DD&to=AAAA-MM-DD
 *     [&tenantSlug=<slug>]
 * `x-platform-secret`. Só leitura, só números, datas e códigos: nenhum nome,
 * OAB, CNJ, conteúdo, mensagem de erro ou preço. Nunca chama um provedor.
 */
import { NextRequest, NextResponse } from "next/server";
import { platformGuard } from "@/lib/sij/platform-auth";
import { parseUsagePeriod } from "@/lib/providers/usage-contract";
import {
  loadPlatformUsage,
  loadTenantUsage,
} from "@/lib/providers/usage-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

const failure = (error: string, status: number) =>
  NextResponse.json({ ok: false, error }, { status });

export async function GET(request: NextRequest) {
  const denied = platformGuard(request);
  if (denied) return denied;

  const params = request.nextUrl.searchParams;
  const now = new Date();
  const period = parseUsagePeriod(params.get("from"), params.get("to"), now);
  if (!period) return failure("INVALID_PERIOD", 400);
  const slug = params.get("tenantSlug");
  if (slug !== null && !SLUG_PATTERN.test(slug)) {
    return failure("INVALID_SLUG", 400);
  }

  try {
    const usage =
      slug === null
        ? await loadPlatformUsage(period, { now })
        : await loadTenantUsage(slug, period, { now });
    if (!usage) return failure("NOT_FOUND", 404);
    return NextResponse.json(usage, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[platform/providers/usage] erro:", error);
    return failure("INTERNAL", 500);
  }
}
