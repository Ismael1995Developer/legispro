/**
 * BUG-007 (docs/reliability/BUGS.md) — converter o mesmo lead em cliente
 * várias vezes ao mesmo tempo (duplo clique, duas abas) cria UM cliente.
 * Concorrência real contra o banco de teste.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createClientFromLead } from "./client-repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-007 — conversão de lead idempotente (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `bug007-${Date.now()}`;
    const TENANT_A = `test-a-${suffix}`;
    const TENANT_B = `test-b-${suffix}`;

    beforeAll(async () => {
      for (const id of [TENANT_A, TENANT_B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
    });

    afterAll(async () => {
      const tenantId = { in: [TENANT_A, TENANT_B] };
      await prisma.client.deleteMany({ where: { tenantId } });
      await prisma.lead.deleteMany({ where: { tenantId } });
      // A5.1A: cadastros garantem o departamento principal do escritório
      // (com auditoria da criação).
      await prisma.auditLog.deleteMany({ where: { tenantId: tenantId } });
      await prisma.department.deleteMany({ where: { tenantId: tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    const newLead = (tenantId: string) =>
      prisma.lead.create({
        data: { trackingCode: randomUUID(), name: "Lead teste", tenantId },
        select: { id: true },
      });

    it("8 conversões simultâneas do mesmo lead: 1 cliente, e todas devolvem ele", async () => {
      const lead = await newLead(TENANT_A);
      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          createClientFromLead(lead.id, TENANT_A),
        ),
      );

      const clients = await prisma.client.findMany({
        where: { convertedFromLeadId: lead.id },
        select: { id: true },
      });
      expect(clients).toHaveLength(1);
      expect(new Set(results.map((r) => r.client.id))).toEqual(
        new Set([clients[0].id]),
      );
      expect(results.filter((r) => r.created)).toHaveLength(1);
    });

    it("lead de outro escritório continua 'não encontrado'", async () => {
      const leadB = await newLead(TENANT_B);
      await expect(createClientFromLead(leadB.id, TENANT_A)).rejects.toThrow(
        /Lead não encontrado/,
      );
      expect(
        await prisma.client.count({ where: { convertedFromLeadId: leadB.id } }),
      ).toBe(0);
    });
  },
);
