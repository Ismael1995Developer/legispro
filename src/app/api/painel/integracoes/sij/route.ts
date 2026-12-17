import { NextRequest, NextResponse } from "next/server";
import { isResourceEnabled } from "@/lib/modules/entitlements";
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
import { monitoringAdminTenant as adminTenant } from "@/lib/publicacoes/admin-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const [
      pipelines,
      switches,
      runs,
      configured,
      oab,
      newPublications,
      lastCron,
    ] = await Promise.all([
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
            // A etapa-alvo pode ter sido desativada depois de salva a regra:
            // a tela precisa do nome e da situação para pedir outra etapa.
            select: {
              category: true,
              targetStageId: true,
              mode: true,
              targetStage: { select: { name: true, active: true } },
            },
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
      // Publicações recebidas e ainda não triadas (indicador da visão geral).
      prisma.courtPublication.count({ where: { tenantId, status: "NOVA" } }),
      // Base da estimativa da próxima atualização automática (ciclo de 12 h).
      prisma.integrationSyncRun.findFirst({
        where: { tenantId, provider: "SIJ", trigger: "CRON" },
        orderBy: { startedAt: "desc" },
        select: { startedAt: true },
      }),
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
      newPublications,
      lastAutomaticRunAt: lastCron?.startedAt ?? null,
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
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    // A confirmação só autoriza a ligação; não é um interruptor nem vai à auditoria.
    const { automationEnabled, syncPaused } = parsed.data;
    const switches = await setAutomationSwitches(
      { automationEnabled, syncPaused },
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ switches });
  } catch (error) {
    return handleApiError(error);
  }
}
