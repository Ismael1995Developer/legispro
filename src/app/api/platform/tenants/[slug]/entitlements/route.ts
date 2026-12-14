/**
 * Ponte LeadForge → Legispro: grava os módulos do plano de um escritório.
 *
 * PUT /api/platform/tenants/:slug/entitlements  { "modules": ["processos", ...] }
 *
 * Autenticação de máquina (header `x-platform-secret` == LEGISPRO_PLATFORM_SECRET).
 * Sem o segredo configurado a rota fica desativada (503). Idempotente: repetir
 * o mesmo corpo não muda nada. `features` (opcional) liga recursos avulsos,
 * como `ai_connect`; ausente = desligado. O `essencial` é sempre incluído. Nunca é uma
 * rota de usuário: não passa por sessão nem por cookie.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  applyBridgeEntitlements,
  parseSyncedAt,
} from "@/lib/modules/bridge-sync";
import { parseCommercialMode } from "@/lib/modules/read-only";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import {
  normalizeFeatures,
  normalizeLimits,
  normalizeModuleList,
} from "@/lib/modules/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503 },
    );
  }
  if (
    !isValidPlatformSecret(request.headers.get("x-platform-secret"), secret)
  ) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json(
      { ok: false, error: "INVALID_SLUG" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "INVALID_JSON" },
      { status: 400 },
    );
  }
  const modules = normalizeModuleList(
    (body as { modules?: unknown } | null)?.modules,
  );
  if (!modules) {
    return NextResponse.json(
      { ok: false, error: "INVALID_MODULES" },
      { status: 400 },
    );
  }
  // Feature-042: limites do plano (hoje só as OABs do DJEN). Ausente = só
  // módulos, como a ponte antiga; o LegisPro cai na OAB inclusa.
  const limits = normalizeLimits((body as { limits?: unknown } | null)?.limits);
  if (!limits) {
    return NextResponse.json(
      { ok: false, error: "INVALID_LIMITS" },
      { status: 400 },
    );
  }
  const features = normalizeFeatures(
    (body as { features?: unknown } | null)?.features,
  );
  if (!features) {
    return NextResponse.json(
      { ok: false, error: "INVALID_FEATURES" },
      { status: 400 },
    );
  }
  const finalModules = Array.from(new Set(["essencial", ...modules]));
  const entitlements = {
    modules: finalModules,
    ...(Object.keys(limits).length > 0 ? { limits } : {}),
    ...(features.length > 0 ? { features } : {}),
  };
  const syncedAt = parseSyncedAt(
    (body as { syncedAt?: unknown } | null)?.syncedAt,
  );

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!tenant) {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND" },
        { status: 404 },
      );
    }
    const outcome = await prisma.$transaction((tx) =>
      applyBridgeEntitlements(tx, {
        tenantId: tenant.id,
        next: entitlements,
        syncedAt,
        mode:
          parseCommercialMode(
            (body as { commercialMode?: unknown } | null)?.commercialMode,
          ) ?? "normal",
        source: "entitlements",
      }),
    );
    // Envio atrasado: responde 200 (a ponte não deve repetir), sem gravar.
    return NextResponse.json({
      ok: true,
      slug,
      ...(outcome === "stale" ? { ignored: "STALE" } : entitlements),
    });
  } catch (error) {
    console.error("[platform/entitlements] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
