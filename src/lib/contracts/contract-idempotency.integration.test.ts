/**
 * BUG-001 (docs/reliability/BUGS.md) — assinar o mesmo contrato duas vezes
 * (duplo clique, reenvio, requisições simultâneas) cria UM contrato, UM
 * pré-processo e UMA ação. Concorrência real contra o banco de teste.
 *
 *   TEST_DATABASE_URL=<banco local *_test> npx vitest run src/lib/contracts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";
import { signContract, ContractError } from "./repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-001 — assinatura de contrato idempotente (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `bug001-${Date.now()}`;
    const TENANT_A = `test-a-${suffix}`;
    const TENANT_B = `test-b-${suffix}`;
    let actor: { id: number };
    let clientA: { id: number };
    let clientB: { id: number };

    beforeAll(async () => {
      for (const id of [TENANT_A, TENANT_B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
        await createTestStage(prisma, {
          tenantId: id,
          key: "PROTOCOLAR_INICIAL",
          name: "Protocolar inicial",
        });
      }
      actor = await prisma.user.create({
        data: {
          name: "Ator BUG-001",
          email: `ator-${suffix}@example.test`,
          passwordHash: "x",
        },
        select: { id: true },
      });
      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente A", tenantId: TENANT_A },
      });
      clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente B", tenantId: TENANT_B },
      });
    });

    afterAll(async () => {
      const tenantId = { in: [TENANT_A, TENANT_B] };
      await prisma.entityReminder.deleteMany({ where: { tenantId } });
      await prisma.legalActionStageHistory.deleteMany({
        where: { action: { tenantId } },
      });
      await prisma.agendaEvent.deleteMany({ where: { tenantId } });
      await prisma.legalAction.deleteMany({ where: { tenantId } });
      await prisma.process.deleteMany({ where: { tenantId } });
      await prisma.contract.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { actorId: actor.id } });
      await prisma.client.deleteMany({ where: { tenantId } });
      await prisma.legalActionStage.deleteMany({ where: { tenantId } });
      await prisma.legalActionPipeline.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { id: actor.id } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    const input = (clientId: number, requestKey?: string) =>
      ({
        clientId,
        area: "civil",
        priority: "normal",
        signedAt: "2026-11-20",
        reminderDays: 7,
        requestKey,
      }) as never;

    async function countFor(contractIds: number[]) {
      return {
        contracts: contractIds.length,
        processes: await prisma.process.count({
          where: { contractId: { in: contractIds } },
        }),
        actions: await prisma.legalAction.count({
          where: { contractId: { in: contractIds } },
        }),
      };
    }

    it("5 envios simultâneos com a mesma chave: 1 contrato, 1 processo, 1 ação", async () => {
      const key = randomUUID();
      const results = await Promise.allSettled(
        Array.from({ length: 5 }, () =>
          signContract(input(clientA.id, key), TENANT_A, actor.id),
        ),
      );

      const created = await prisma.contract.findMany({
        where: { tenantId: TENANT_A, clientId: clientA.id },
        select: { id: true },
      });
      expect(await countFor(created.map((c) => c.id))).toEqual({
        contracts: 1,
        processes: 1,
        actions: 1,
      });
      // Todos os envios respondem com o MESMO contrato (nenhum 500).
      for (const r of results) {
        expect(r.status).toBe("fulfilled");
        if (r.status === "fulfilled") expect(r.value.id).toBe(created[0].id);
      }
    });

    it("reenvio depois de concluído devolve o mesmo contrato, sem criar nada", async () => {
      const key = randomUUID();
      const first = await signContract(
        input(clientA.id, key),
        TENANT_A,
        actor.id,
      );
      const before = await prisma.contract.count({
        where: { tenantId: TENANT_A },
      });
      const again = await signContract(
        input(clientA.id, key),
        TENANT_A,
        actor.id,
      );

      expect(again.id).toBe(first.id);
      expect(
        await prisma.contract.count({ where: { tenantId: TENANT_A } }),
      ).toBe(before);
    });

    it("a mesma chave em OUTRO escritório não devolve o contrato de A", async () => {
      const key = randomUUID();
      const inA = await signContract(
        input(clientA.id, key),
        TENANT_A,
        actor.id,
      );

      const attempt = signContract(input(clientB.id, key), TENANT_B, actor.id);
      await expect(attempt).rejects.toBeInstanceOf(ContractError);
      await expect(attempt).rejects.toMatchObject({ status: 409 });
      expect(
        await prisma.contract.count({ where: { tenantId: TENANT_B } }),
      ).toBe(0);
      expect(inA.id).toBeGreaterThan(0);
    });

    it("o AuditLog da assinatura sai com o escritório preenchido", async () => {
      const signed = await signContract(
        input(clientA.id, randomUUID()),
        TENANT_A,
        actor.id,
      );
      const logs = await prisma.auditLog.findMany({
        where: { entityType: "Contract", entityId: String(signed.id) },
        select: { tenantId: true },
      });
      expect(logs.length).toBeGreaterThan(0);
      expect(logs.every((l) => l.tenantId === TENANT_A)).toBe(true);
    });
  },
);
