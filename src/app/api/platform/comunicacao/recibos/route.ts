/**
 * Ponte LeadForge → LegisPro: alcance e ciência dos avisos de manutenção
 * (Feature-064).
 *
 * GET /api/platform/comunicacao/recibos?ids=a,b — autenticação de máquina
 * (`x-platform-secret`). Sem o segredo a rota fica desativada (503). Devolve
 * só números por aviso, somados entre escritórios: nenhum usuário, e-mail,
 * nome ou escritório.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import { prisma } from "@/lib/prisma";
import { countMaintenanceReceipts } from "@/lib/comunicacao/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const idsSchema = z
  .string()
  .max(6_600)
  .transform((raw) => [
    ...new Set(
      raw
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ])
  .pipe(
    z
      .array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/))
      .min(1)
      .max(100),
  );

export async function GET(request: NextRequest) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503, headers: NO_STORE },
    );
  }
  if (
    !isValidPlatformSecret(request.headers.get("x-platform-secret"), secret)
  ) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401, headers: NO_STORE },
    );
  }
  const parsed = idsSchema.safeParse(
    request.nextUrl.searchParams.get("ids") ?? "",
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "INVALID_IDS" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const items = await countMaintenanceReceipts(prisma, parsed.data);
    return NextResponse.json({ ok: true, items }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { ok: false, error: "UNAVAILABLE" },
      { status: 503, headers: NO_STORE },
    );
  }
}
