/**
 * Grava as respostas do popup de entrada: áreas marcadas e formas aceitas.
 */

import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/integracoes/settings";
import { AREA_LABELS } from "@/lib/processos/labels";
import { DEFAULT_PAYMENT_METHODS } from "./payment-defaults";
import {
  OFFICE_AREA_CHOICES,
  OFFICE_PAYMENT_CHOICES,
  OFFICE_SETUP_KEY,
  OfficeSetupError,
  officeSetupPending,
  parseOfficeSetupAnswers,
  type SetupChoice,
} from "./office-setup";

const KNOWN_PAYMENTS = new Set(
  DEFAULT_PAYMENT_METHODS.map((item) => item.value),
);

export interface OfficeSetupView {
  pending: boolean;
  areas: SetupChoice[];
  payments: SetupChoice[];
}

export async function readOfficeSetup(
  tenantId: string,
): Promise<OfficeSetupView> {
  const [done, areaCount] = await Promise.all([
    getSetting(OFFICE_SETUP_KEY, tenantId),
    prisma.systemOption.count({ where: { tenantId, kind: "area" } }),
  ]);
  return {
    pending: officeSetupPending(done, areaCount),
    areas: [...OFFICE_AREA_CHOICES],
    payments: [...OFFICE_PAYMENT_CHOICES],
  };
}

export async function completeOfficeSetup(
  tenantId: string,
  input: { areas?: unknown; payments?: unknown },
): Promise<void> {
  const answers = parseOfficeSetupAnswers(input);
  const current = await readOfficeSetup(tenantId);
  if (!current.pending) {
    throw new OfficeSetupError("O escritório já foi configurado.", 409);
  }

  const selectedPayments = new Set(answers.payments);
  await prisma.$transaction(async (tx) => {
    await tx.systemOption.createMany({
      data: answers.areas.map((value, index) => ({
        tenantId,
        kind: "area",
        value,
        label: AREA_LABELS[value] ?? value,
        sortOrder: index + 1,
        active: true,
      })),
      skipDuplicates: true,
    });

    const existing = await tx.systemOption.findMany({
      where: { tenantId, kind: "payment_method" },
    });
    const have = new Set(existing.map((row) => row.value));
    const missing = DEFAULT_PAYMENT_METHODS.filter(
      (item) => !have.has(item.value),
    );
    if (missing.length > 0) {
      const start = existing.reduce(
        (max, row) => Math.max(max, row.sortOrder),
        0,
      );
      await tx.systemOption.createMany({
        data: missing.map((item, index) => ({
          tenantId,
          kind: "payment_method",
          value: item.value,
          label: item.label,
          sortOrder: start + index + 1,
          active: selectedPayments.has(item.value),
        })),
        skipDuplicates: true,
      });
    }
    for (const row of existing) {
      if (!KNOWN_PAYMENTS.has(row.value)) continue;
      const active = selectedPayments.has(row.value);
      if (row.active !== active) {
        await tx.systemOption.update({
          where: { id: row.id },
          data: { active },
        });
      }
    }

    await tx.setting.upsert({
      where: { tenantId_key: { tenantId, key: OFFICE_SETUP_KEY } },
      create: { tenantId, key: OFFICE_SETUP_KEY, value: "1" },
      update: { value: "1" },
    });
  });
}
