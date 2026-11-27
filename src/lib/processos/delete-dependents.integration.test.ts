/**
 * BUG-006 (docs/reliability/BUGS.md) — excluir processo/cliente com vínculos
 * responde 409 com mensagem clara e NÃO apaga nada. Antes: relações
 * `Restrict` fora da contagem viravam erro de FK (500), e relações
 * `Cascade` fora da contagem (honorários, parceiros, recebíveis) sumiam sem
 * aviso. Banco de teste real.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { deleteProcess } from "./process-repository";
import { deleteClient } from "@/lib/clientes/client-repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-006 — exclusão com vínculos (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const TENANT = `test-bug006-${Date.now()}`;

    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: TENANT, slug: TENANT, name: TENANT },
      });
    });

    afterAll(async () => {
      const t = { tenantId: TENANT };
      await prisma.processValue.deleteMany({ where: t });
      await prisma.feeConfiguration.deleteMany({ where: { process: t } });
      await prisma.clientCaseReceipt.deleteMany({ where: { client: t } });
      await prisma.contract.deleteMany({ where: t });
      await prisma.process.deleteMany({ where: t });
      await prisma.client.deleteMany({ where: t });
      await prisma.tenant.deleteMany({ where: { id: TENANT } });
      await prisma.$disconnect();
    });

    const newClient = () =>
      prisma.client.create({
        data: { type: "PF", name: "Cliente", tenantId: TENANT },
        select: { id: true },
      });
    const newProcess = (clientId: number) =>
      prisma.process.create({
        data: {
          clientId,
          area: "civil",
          status: "em_andamento",
          tenantId: TENANT,
        },
        select: { id: true },
      });

    it("processo com valor (Restrict): 409 em vez de erro de FK, nada apagado", async () => {
      const c = await newClient();
      const p = await newProcess(c.id);
      await prisma.processValue.create({
        data: {
          tenantId: TENANT,
          processId: p.id,
          kind: "CAUSA",
          amount: 1000,
        },
      });

      await expect(deleteProcess(p.id, TENANT)).rejects.toMatchObject({
        status: 409,
      });
      expect(await prisma.process.count({ where: { id: p.id } })).toBe(1);
    });

    it("processo com honorário (Cascade): 409, o honorário NÃO some", async () => {
      const c = await newClient();
      const p = await newProcess(c.id);
      await prisma.feeConfiguration.create({
        data: { processId: p.id, kind: "FIXO" },
      });

      await expect(deleteProcess(p.id, TENANT)).rejects.toMatchObject({
        status: 409,
      });
      expect(
        await prisma.feeConfiguration.count({ where: { processId: p.id } }),
      ).toBe(1);
    });

    it("cliente com contrato (Restrict): 409 em vez de erro de FK", async () => {
      const c = await newClient();
      await prisma.contract.create({
        data: {
          tenantId: TENANT,
          clientId: c.id,
          area: "civil",
          signedAt: new Date(),
        },
      });

      await expect(deleteClient(c.id, TENANT)).rejects.toMatchObject({
        status: 409,
      });
      expect(await prisma.client.count({ where: { id: c.id } })).toBe(1);
    });

    it("cliente com recebível (Cascade): 409, o recebível NÃO some", async () => {
      const c = await newClient();
      await prisma.clientCaseReceipt.create({
        data: {
          clientId: c.id,
          sourceType: "MANUAL",
          sourceId: 1,
          amount: 500,
          dueDate: new Date(),
        },
      });

      await expect(deleteClient(c.id, TENANT)).rejects.toMatchObject({
        status: 409,
      });
      expect(
        await prisma.clientCaseReceipt.count({ where: { clientId: c.id } }),
      ).toBe(1);
    });

    it("sem vínculos: processo e cliente continuam podendo ser excluídos", async () => {
      const c = await newClient();
      const p = await newProcess(c.id);
      await deleteProcess(p.id, TENANT);
      await deleteClient(c.id, TENANT);
      expect(await prisma.process.count({ where: { id: p.id } })).toBe(0);
      expect(await prisma.client.count({ where: { id: c.id } })).toBe(0);
    });
  },
);
