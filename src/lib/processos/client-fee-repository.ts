/**
 * Honorários independentes — ligados ao cliente (contrato e processo
 * opcionais). Escopo SEMPRE por `tenantId` próprio da linha; cliente,
 * contrato e processo são conferidos no mesmo escritório antes de gravar.
 * Estimativa nunca vira lançamento sozinha.
 */
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { decimalToNumberOrNull } from "@/lib/money";
import type { FeeConfigurationDTO } from "./fee-types";
import type {
  ClientFeeCreateInput,
  ClientFeeUpdateInput,
} from "./fee-validation";
import { FeeError, newFeeFields, toFeeDTO } from "./fee-repository";

async function assertLinks(
  tenantId: string,
  clientId: number,
  contractId?: number | null,
  processId?: number | null,
): Promise<number | null> {
  const client = await prisma.client.findFirst({
    where: { id: clientId, tenantId },
    select: { id: true },
  });
  if (!client) throw new FeeError("Cliente não encontrado", 404);
  if (contractId) {
    const contract = await prisma.contract.findFirst({
      where: { id: contractId, tenantId, clientId },
      select: { id: true },
    });
    if (!contract)
      throw new FeeError("Contrato não encontrado para este cliente", 404);
  }
  if (!processId) return null;
  const process = await prisma.process.findFirst({
    where: { id: processId, tenantId, clientId },
    select: { claimValue: true },
  });
  if (!process)
    throw new FeeError("Processo não encontrado para este cliente", 404);
  return decimalToNumberOrNull(process.claimValue);
}

async function claimValueOf(tenantId: string, processId: number | null) {
  if (!processId) return null;
  const process = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: { claimValue: true },
  });
  return decimalToNumberOrNull(process?.claimValue);
}

export async function listClientFees(
  tenantId: string,
  clientId: number,
): Promise<FeeConfigurationDTO[]> {
  await assertLinks(tenantId, clientId);
  const rows = await prisma.feeConfiguration.findMany({
    where: { tenantId, clientId },
    orderBy: { createdAt: "asc" },
    include: { process: { select: { claimValue: true } } },
  });
  return rows.map(({ process, ...row }) =>
    toFeeDTO(row, decimalToNumberOrNull(process?.claimValue)),
  );
}

export async function createClientFee(
  tenantId: string,
  input: ClientFeeCreateInput,
  actorId: number,
): Promise<FeeConfigurationDTO> {
  const claimValue = await assertLinks(
    tenantId,
    input.clientId,
    input.contractId,
    input.processId,
  );
  const row = await prisma.feeConfiguration.create({
    data: {
      tenantId,
      clientId: input.clientId,
      contractId: input.contractId ?? null,
      processId: input.processId ?? null,
      kind: input.kind,
      percentage: input.percentage ?? null,
      fixedAmount: input.fixedAmount ?? null,
      fixedPaymentPlan: input.fixedPaymentPlan ?? null,
      ...newFeeFields(input),
      notes: input.notes ?? null,
    },
  });
  await recordAudit({
    actorId,
    action: "CREATE",
    entityType: "FeeConfiguration",
    entityId: row.id,
    changes: input,
  });
  return toFeeDTO(row, claimValue);
}

async function findClientFee(tenantId: string, feeId: number) {
  const existing = await prisma.feeConfiguration.findFirst({
    where: { id: feeId, tenantId, clientId: { not: null } },
  });
  if (!existing) throw new FeeError("Honorário não encontrado", 404);
  return existing;
}

export async function updateClientFee(
  tenantId: string,
  feeId: number,
  input: ClientFeeUpdateInput,
  actorId: number,
): Promise<FeeConfigurationDTO> {
  const existing = await findClientFee(tenantId, feeId);
  if (input.contractId)
    await assertLinks(tenantId, existing.clientId!, input.contractId);
  const nextBase = input.successBase ?? existing.successBase;
  const nextBaseAmount =
    input.successBaseAmount ??
    decimalToNumberOrNull(existing.successBaseAmount);
  if (
    existing.kind === "exito" &&
    nextBase &&
    nextBase !== "causa" &&
    nextBaseAmount == null
  )
    throw new FeeError("Informe o valor da base escolhida");
  const { recurringStartDate: _s, recurringEndDate: _e, ...data } = input;
  const row = await prisma.feeConfiguration.update({
    where: { id: feeId },
    data,
  });
  await recordAudit({
    actorId,
    action: "UPDATE",
    entityType: "FeeConfiguration",
    entityId: feeId,
    changes: input,
  });
  return toFeeDTO(row, await claimValueOf(tenantId, row.processId));
}

export async function deleteClientFee(
  tenantId: string,
  feeId: number,
  actorId: number,
): Promise<void> {
  await findClientFee(tenantId, feeId);
  await prisma.feeConfiguration.delete({ where: { id: feeId } });
  await recordAudit({
    actorId,
    action: "DELETE",
    entityType: "FeeConfiguration",
    entityId: feeId,
    changes: {},
  });
}
