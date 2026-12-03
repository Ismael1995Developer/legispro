/**
 * Guia Inteligente — ciclo de aprendizado por contratação.
 *
 * REGRA: só uma CONTRATAÇÃO CONFIRMADA identificada pela LeadForge reinicia o
 * aprendizado do escritório. Mudar o acesso (bloqueado → ativo) NÃO reinicia:
 * isso também acontece quando um pagamento atrasado é regularizado. Sem o
 * campo `hiring` (LeadForge antiga, campo ausente ou malformado), nada é
 * reiniciado. Contrato completo: docs/legispro/GUIA-INTELIGENTE.md.
 *
 * `hiring` = `{ id, confirmedAt }`:
 * - `id`: identificador estável da contratação (a assinatura paga vigente);
 *   o mesmo em renovação, regularização de pagamento, upgrade e reenvio;
 * - `confirmedAt`: momento da confirmação do primeiro pagamento dessa
 *   contratação (ordena eventos fora de ordem).
 *
 * Decisão por escritório (cada passo é UM `UPDATE` condicional, atômico):
 * - nenhuma contratação registrada, e a ponte JÁ trouxe o escritório ativo
 *   sem contratação (teste) ANTES desta confirmação: é a primeira contratação
 *   depois do teste, reinicia uma única vez;
 * - nenhuma contratação registrada e a confirmação é anterior à PRIMEIRA vez
 *   que o LegisPro viu o escritório assim (ou nunca o viu): assinatura antiga recebendo o
 *   campo pela primeira vez, ou escritório que já nasceu contratado — só
 *   registra, nada é reiniciado;
 * - mesmo `id`: nada (renovação, duplicado, reprocessado, simultâneo);
 * - `id` diferente e `confirmedAt` mais recente: nova contratação, sobe o
 *   ciclo uma única vez;
 * - `id` diferente e `confirmedAt` igual ou mais antigo: evento atrasado
 *   (fora de ordem), ignorado, sem desfazer a contratação mais nova.
 * A preferência de ligar ou desligar as orientações é sempre mantida.
 */
import type { PrismaClient } from "@prisma/client";
import { applyTenantAccess } from "@/lib/platform/access-block";
import type { AccessValue } from "@/lib/platform/access-block";

export const HIRING_RESET_REASON = "hiring_confirmed";

const HIRING_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,99}$/;

export interface HiringRef {
  id: string;
  confirmedAt: Date;
}

/** `hiring` do corpo da ponte; qualquer coisa fora do formato vira `null`
 * (ignorado, nunca erro). */
export function parseHiring(value: unknown): HiringRef | null {
  if (!value || typeof value !== "object") return null;
  const { id, confirmedAt } = value as Record<string, unknown>;
  if (typeof id !== "string" || !HIRING_ID_RE.test(id)) return null;
  if (typeof confirmedAt !== "string") return null;
  const at = new Date(confirmedAt);
  if (Number.isNaN(at.getTime())) return null;
  // Data no futuro distante não ordena nada de forma confiável.
  if (at.getTime() > Date.now() + 24 * 3600 * 1000) return null;
  return { id, confirmedAt: at };
}

export type HiringOutcome = "RECORDED" | "RESET" | "UNCHANGED" | "STALE";

export async function registerHiring(
  prisma: PrismaClient,
  tenantId: string,
  hiring: HiringRef,
): Promise<HiringOutcome> {
  const created = await prisma.tenantLearningState.createMany({
    data: [
      { tenantId, lastHiringId: hiring.id, lastHiringAt: hiring.confirmedAt },
    ],
    skipDuplicates: true,
  });
  if (created.count === 1) return "RECORDED";
  // Escritório sem contratação registrada: primeira depois do teste reinicia;
  // assinatura antiga só registra. O UPDATE é condicional ao que foi lido.
  const state = await prisma.tenantLearningState.findUnique({
    where: { tenantId },
    select: { lastHiringId: true, observedWithoutHiringAt: true },
  });
  if (state && state.lastHiringId === null) {
    const afterTrial =
      state.observedWithoutHiringAt !== null &&
      hiring.confirmedAt.getTime() > state.observedWithoutHiringAt.getTime();
    const first = await prisma.tenantLearningState.updateMany({
      where: {
        tenantId,
        lastHiringId: null,
        observedWithoutHiringAt: state.observedWithoutHiringAt,
      },
      data: afterTrial
        ? {
            lastHiringId: hiring.id,
            lastHiringAt: hiring.confirmedAt,
            epoch: { increment: 1 },
            resetReason: HIRING_RESET_REASON,
            resetAt: new Date(),
          }
        : { lastHiringId: hiring.id, lastHiringAt: hiring.confirmedAt },
    });
    if (first.count === 1) return afterTrial ? "RESET" : "RECORDED";
  }
  const changed = await prisma.tenantLearningState.updateMany({
    where: {
      tenantId,
      lastHiringId: { not: hiring.id },
      OR: [
        { lastHiringAt: null },
        { lastHiringAt: { lt: hiring.confirmedAt } },
      ],
    },
    data: {
      lastHiringId: hiring.id,
      lastHiringAt: hiring.confirmedAt,
      epoch: { increment: 1 },
      resetReason: HIRING_RESET_REASON,
      resetAt: new Date(),
    },
  });
  if (changed.count === 1) return "RESET";
  const row = await prisma.tenantLearningState.findUnique({
    where: { tenantId },
    select: { lastHiringId: true },
  });
  return row?.lastHiringId === hiring.id ? "UNCHANGED" : "STALE";
}

/**
 * Anota a PRIMEIRA vez que a ponte trouxe o escritório com acesso ativo e SEM
 * contratação (teste). Guarda a primeira, não a última: um envio atrasado que
 * chegue entre o pagamento e o `hiring` não pode empurrar a data para depois da
 * confirmação e impedir um reinício legítimo. Ver `registerHiring`.
 */
export async function noteAccessWithoutHiring(
  prisma: PrismaClient,
  tenantId: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.tenantLearningState.createMany({
    data: [{ tenantId, observedWithoutHiringAt: now }],
    skipDuplicates: true,
  });
  await prisma.tenantLearningState.updateMany({
    where: { tenantId, lastHiringId: null, observedWithoutHiringAt: null },
    data: { observedWithoutHiringAt: now },
  });
}

/** Aplica o acesso (como sempre) e, se vier `hiring` válido com o acesso
 * ativo, registra a contratação. */
export async function applyAccessAndRegisterHiring(
  prisma: PrismaClient,
  tenantId: string,
  access: AccessValue,
  hiring: unknown,
): Promise<{ learningReset: boolean; outcome: HiringOutcome | null }> {
  await applyTenantAccess(prisma, tenantId, access);
  const ref = access === "active" ? parseHiring(hiring) : null;
  if (!ref) {
    if (access === "active") await noteAccessWithoutHiring(prisma, tenantId);
    return { learningReset: false, outcome: null };
  }
  const outcome = await registerHiring(prisma, tenantId, ref);
  return { learningReset: outcome === "RESET", outcome };
}
