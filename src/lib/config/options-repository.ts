/**
 * CRUD das listas configuráveis (SystemOption). Usado pela tela de
 * Configurações e pelos formulários que consomem as listas (financeiro etc.).
 */

import { prisma } from "@/lib/prisma";
import { financialDefaultsToSeed } from "./finance-defaults";
import { paymentDefaultsToSeed } from "./payment-defaults";
import { slugifyOption, type OptionDTO } from "./options";

export class OptionNotFoundError extends Error {
  status = 404;
  constructor(message = "Opção não encontrada.") {
    super(message);
  }
}

function toDTO(o: {
  id: number;
  kind: string;
  value: string;
  label: string;
  sortOrder: number;
  active: boolean;
}): OptionDTO {
  return {
    id: o.id,
    kind: o.kind,
    value: o.value,
    label: o.label,
    sortOrder: o.sortOrder,
    active: o.active,
  };
}

export async function ensureDefaultFinancialCategories(
  db: Pick<typeof prisma, "systemOption">,
  tenantId: string,
): Promise<void> {
  await ensureOptionKit(
    db,
    tenantId,
    "financial_category",
    financialDefaultsToSeed,
  );
}

export async function ensureDefaultPaymentMethods(
  db: Pick<typeof prisma, "systemOption">,
  tenantId: string,
): Promise<void> {
  await ensureOptionKit(db, tenantId, "payment_method", paymentDefaultsToSeed);
}

async function ensureOptionKit(
  db: Pick<typeof prisma, "systemOption">,
  tenantId: string,
  kind: string,
  rowsFor: (existingCount: number) => { value: string; label: string }[],
): Promise<void> {
  const existing = await db.systemOption.count({
    where: { kind, tenantId },
  });
  const rows = rowsFor(existing);
  if (rows.length === 0) return;
  await db.systemOption.createMany({
    data: rows.map((item, index) => ({
      tenantId,
      kind,
      value: item.value,
      label: item.label,
      sortOrder: index + 1,
      active: true,
    })),
    skipDuplicates: true,
  });
}

export async function listOptions(
  kind: string,
  tenantId: string,
  opts: { activeOnly?: boolean } = {},
): Promise<OptionDTO[]> {
  if (kind === "financial_category") {
    await ensureDefaultFinancialCategories(prisma, tenantId);
  }
  if (kind === "payment_method") {
    await ensureDefaultPaymentMethods(prisma, tenantId);
  }
  const rows = await prisma.systemOption.findMany({
    where: { kind, tenantId, ...(opts.activeOnly ? { active: true } : {}) },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  return rows.map(toDTO);
}

export async function createOption(
  input: {
    kind: string;
    label: string;
    value?: string;
  },
  tenantId: string,
): Promise<OptionDTO> {
  const value = (input.value?.trim() || slugifyOption(input.label)).slice(
    0,
    50,
  );
  const max = await prisma.systemOption.aggregate({
    where: { kind: input.kind, tenantId },
    _max: { sortOrder: true },
  });
  const existingOption = await prisma.systemOption.findFirst({
    where: { kind: input.kind, value, tenantId },
  });
  const created = existingOption
    ? await prisma.systemOption.update({
        where: { id: existingOption.id },
        data: { label: input.label.trim(), active: true },
      })
    : await prisma.systemOption.create({
        data: {
          tenantId,
          kind: input.kind,
          value,
          label: input.label.trim(),
          sortOrder: (max._max.sortOrder ?? 0) + 1,
        },
      });
  return toDTO(created);
}

export async function updateOption(
  id: number,
  tenantId: string,
  data: { label?: string; active?: boolean; sortOrder?: number },
): Promise<OptionDTO> {
  const owned = await prisma.systemOption.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });
  if (!owned) throw new OptionNotFoundError();
  const updated = await prisma.systemOption.update({
    where: { id },
    data: {
      ...(data.label !== undefined ? { label: data.label.trim() } : {}),
      ...(data.active !== undefined ? { active: data.active } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
    },
  });
  return toDTO(updated);
}

export async function deleteOption(
  id: number,
  tenantId: string,
): Promise<void> {
  await prisma.systemOption.deleteMany({ where: { id, tenantId } });
}
