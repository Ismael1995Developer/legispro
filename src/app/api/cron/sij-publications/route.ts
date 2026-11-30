/**
 * Importação das publicações do SIJ — POST /api/cron/sij-publications
 *
 * Para um agendador externo (2x/dia): segredo no header `x-cron-secret`
 * (== CRON_SECRET), comparado em tempo constante. Sem CRON_SECRET a rota fica
 * desativada (503).
 *
 * Feature-025.4: o token do SIJ é da PLATAFORMA (SIJ_API_TOKEN); percorre os
 * escritórios ATIVOS, um a um — a OAB de cada escritório decide quais publicações
 * ele recebe. Escritório com falha não impede os
 * demais; a resposta é 500 (`ok: false`) se algum falhar, para o agendador
 * detectar. Idempotente: repetir não duplica publicação nem sugestão.
 */
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncSijPublications } from "@/lib/publicacoes/sync";
import { isSijConfigured } from "@/lib/sij/config";
import { isCentralSijSyncEnabled } from "@/lib/sij/flags";
import {
  isResourceEnabled,
  parseEntitlements,
} from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "SIJ_SYNC_DISABLED" },
      { status: 503 },
    );
  }
  if (!sameSecret(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  if (!(await isSijConfigured())) {
    return NextResponse.json(
      { ok: false, error: "SIJ_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  // Bloco A1 (MJ-001): uma leitura por conta do fornecedor, distribuída às OABs
  // ACTIVE. A resposta tem só números (nada de escritório, OAB ou conteúdo).
  if (isCentralSijSyncEnabled()) {
    try {
      const { getSijAccounts, runCentralSijSync } = await import(
        "@/lib/sij/central-sync"
      );
      const accounts = [];
      for (const account of getSijAccounts()) {
        const result = await runCentralSijSync({ trigger: "CRON", account });
        accounts.push({
          accountKey: result.accountKey,
          status: result.status,
          skippedReason: result.skippedReason ?? null,
          checkpointAdvanced: result.checkpointAdvanced,
          ...result.metrics,
        });
      }
      const ok = accounts.every((a) => a.status !== "FAILED");
      return NextResponse.json(
        { ok, mode: "central", accounts },
        { status: ok ? 200 : 500 },
      );
    } catch (error) {
      console.error("[cron/sij-publications] erro na ingestão central:", error);
      return NextResponse.json(
        { ok: false, error: "INTERNAL" },
        { status: 500 },
      );
    }
  }

  try {
    const tenants = await prisma.tenant.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, entitlements: true },
      orderBy: { id: "asc" },
    });
    const summary = { tenants: 0, succeeded: 0, skipped: 0, failed: 0 };
    for (const tenant of tenants) {
      // Escritório sem Processos ou sem o SIJ no plano (Feature-043) não
      // sincroniza; tenant antigo sem plano (`null`) segue com tudo.
      const modules = parseEntitlements(tenant.entitlements);
      if (
        !isResourceEnabled(modules, "processes") ||
        !isResourceEnabled(modules, SIJ_RESOURCE)
      ) {
        summary.skipped += 1;
        continue;
      }
      summary.tenants += 1;
      try {
        const result = await syncSijPublications({
          tenantId: tenant.id,
          trigger: "CRON",
        });
        if (result.status === "SKIPPED") summary.skipped += 1;
        else if (result.status === "OK") summary.succeeded += 1;
        else summary.failed += 1;
      } catch (error) {
        console.error(
          "[cron/sij-publications] falha no escritório",
          tenant.id,
          error,
        );
        summary.failed += 1;
      }
    }
    const ok = summary.failed === 0;
    return NextResponse.json({ ok, ...summary }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[cron/sij-publications] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
