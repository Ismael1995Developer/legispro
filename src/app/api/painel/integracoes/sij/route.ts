import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import {
  assertResourceEnabled,
  isResourceEnabled,
} from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isSijConfigured } from "@/lib/sij/config";
import { getTenantOabSummary } from "@/lib/sij/oab";
import {
  PUBLICATION_CATEGORIES,
  PUBLICATION_CATEGORY_LABELS,
} from "@/lib/publicacoes/classify";
import {
  getAutomationSwitches,
  savePipelineRules,
  setAutomationSwitches,
} from "@/lib/publicacoes/rules";
import {
  automationSwitchesSchema,
  pipelineRulesSchema,
} from "@/lib/publicacoes/validation";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin humano do escritório, com o módulo de Processos no plano e, para
 * alterar algo, o SIJ no plano (Feature-043: Plus/Premium ou extra no Basic).
 */
async function adminTenant(options: { requireSij: boolean }) {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "processes");
  if (options.requireSij) assertResourceEnabled(tenant.modules, SIJ_RESOURCE);
  return { user, tenant };
}

/** GET — estado da integração (o token é da plataforma e nunca é exposto), OAB dos
 * advogados, fluxos com etapas e regras, interruptores e as últimas execuções.
 * Sem o SIJ no plano responde só `{ entitled: false }`, para a tela oferecer a
 * contratação em vez de um erro. */
export async function GET() {
  try {
    const { tenant } = await adminTenant({ requireSij: false });
    if (!isResourceEnabled(tenant.modules, SIJ_RESOURCE)) {
      return NextResponse.json({ entitled: false });
    }
    const tenantId = tenant.tenantId;
    const [pipelines, switches, runs, configured, oab] = await Promise.all([
      prisma.legalActionPipeline.findMany({
        where: { tenantId, active: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          id: true,
          key: true,
          name: true,
          area: true,
          stages: {
            where: { tenantId, active: true },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            select: { id: true, key: true, name: true, isClosing: true },
          },
          rules: {
            where: { active: true },
            select: { category: true, targetStageId: true, mode: true },
          },
        },
      }),
      getAutomationSwitches(tenantId),
      prisma.integrationSyncRun.findMany({
        where: { tenantId, provider: "SIJ" },
        orderBy: { startedAt: "desc" },
        take: 10,
        select: {
          id: true,
          trigger: true,
          status: true,
          startedAt: true,
          finishedAt: true,
          windowFrom: true,
          windowTo: true,
          fetched: true,
          created: true,
          updated: true,
          skipped: true,
          linked: true,
          suggested: true,
          applied: true,
          errorMessage: true,
          triggeredBy: { select: { name: true } },
        },
      }),
      isSijConfigured(tenantId),
      getTenantOabSummary(prisma, tenantId),
    ]);
    return NextResponse.json({
      entitled: true,
      configured,
      // A integração só funciona com ao menos uma OAB cadastrada.
      oab: { count: oab.oabs.size, missing: oab.missing },
      categories: PUBLICATION_CATEGORIES.map((key) => ({
        key,
        label: PUBLICATION_CATEGORY_LABELS[key],
      })),
      pipelines,
      switches,
      runs,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT — substitui as regras de UM fluxo do escritório. */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant({ requireSij: true });
    const parsed = pipelineRulesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const rules = await savePipelineRules(
      parsed.data.pipelineId,
      parsed.data.rules,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ rules });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH — interruptores: automação geral e pausa da sincronização. */
export async function PATCH(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant({ requireSij: true });
    const parsed = automationSwitchesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const switches = await setAutomationSwitches(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ switches });
  } catch (error) {
    return handleApiError(error);
  }
}
