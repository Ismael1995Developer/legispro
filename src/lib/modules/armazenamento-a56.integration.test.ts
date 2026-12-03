/**
 * A5.6 — auditoria do armazenamento real, política de legado e modo somente
 * leitura gravado pela ponte. Dados sintéticos, banco de teste descartável.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import {
  assertUserSeat,
  jsonBytes,
  usedStorageBytes,
  utf8Bytes,
  withStorageReservation,
} from "@/lib/modules/quotas";
import { applyBridgeEntitlements } from "@/lib/modules/bridge-sync";
import { commercialModeOf } from "@/lib/modules/read-only";
import {
  diagnoseLegacyTenants,
  regularizeLegacyTenant,
} from "@/lib/modules/legacy-regularization";
import { tenantLimitStatus } from "@/lib/modules/limits";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "A5.6 — armazenamento real, legado e somente leitura (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const s = `a56b-${Date.now()}`;
    const A = `t-a-${s}`;
    const B = `t-b-${s}`;
    const LEG = `t-leg-${s}`;
    let clientA = 0;
    let clientB = 0;
    let templateA = 0;

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: {
            id,
            slug: id,
            name: id,
            entitlements: {
              modules: ["essencial"],
              limits: { storageGb: 1, users: 5 },
            },
          },
        });
      }
      await prisma.tenant.create({ data: { id: LEG, slug: LEG, name: LEG } });
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      clientB = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente B", tenantId: B },
        })
      ).id;
      templateA = (
        await prisma.documentTemplate.create({
          data: {
            name: "Modelo",
            type: "outros",
            content: "modelo ção",
            variables: [],
            tenantId: A,
          },
        })
      ).id;
    });

    afterAll(async () => {
      const tenantId = { in: [A, B, LEG] };
      await prisma.generatedDocument.deleteMany({
        where: { client: { tenantId } },
      });
      await prisma.documentTemplate.deleteMany({ where: { tenantId } });
      await prisma.client.deleteMany({ where: { tenantId } });
      await prisma.auditLog.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    it("armazenamento = modelos + conteúdo + snapshot `data` dos documentos, só do escritório", async () => {
      const content = "texto do documento ção";
      const data = { cliente: "Cliente A", valor: "R$ 1,00" };
      await prisma.generatedDocument.create({
        data: {
          title: "Doc A",
          content,
          data,
          clientId: clientA,
          templateId: templateA,
        },
      });
      // Documento de outro escritório: nunca entra na conta de A.
      await prisma.generatedDocument.create({
        data: {
          title: "Doc B",
          content: "x".repeat(5000),
          data: { z: 1 },
          clientId: clientB,
        },
      });
      const used = await usedStorageBytes(A, prisma);
      const dataText = (
        await prisma.$queryRaw<
          { t: string }[]
        >`SELECT "data"::text AS t FROM "GeneratedDocument" WHERE "title" = 'Doc A'`
      )[0].t;
      expect(used).toBe(
        utf8Bytes("modelo ção") + utf8Bytes(content) + utf8Bytes(dataText),
      );
      expect(used).toBeLessThan(5000);
      // A reserva usa a mesma ordem de grandeza do que será gravado.
      expect(jsonBytes(data)).toBeGreaterThan(0);
    });

    it("documento atribuído por processo do escritório é contado uma vez, não duas", async () => {
      const proc = await prisma.process.create({
        data: { area: "civil", tenantId: A, clientId: clientA },
      });
      const before = await usedStorageBytes(A, prisma);
      await prisma.generatedDocument.create({
        data: {
          title: "Doc P",
          content: "abc",
          clientId: clientA,
          processId: proc.id,
        },
      });
      expect((await usedStorageBytes(A, prisma)) - before).toBe(3);
      await prisma.generatedDocument.deleteMany({
        where: { processId: proc.id },
      });
      await prisma.process.delete({ where: { id: proc.id } });
    });

    it("reserva sob trava: dois envios simultâneos que não cabem juntos, só um grava", async () => {
      const used = await usedStorageBytes(B, prisma);
      const cap = used + 1000;
      const attempt = () =>
        withStorageReservation(
          B,
          800,
          (tx) =>
            tx.generatedDocument.create({
              data: {
                title: "Conc",
                content: "y".repeat(800),
                clientId: clientB,
              },
            }),
          cap,
        );
      const results = await Promise.allSettled([attempt(), attempt()]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    });

    describe("política de legado (entitlements nulo)", () => {
      it("padrão `open`: sem plano gravado segue sem teto (comportamento anterior)", async () => {
        await expect(assertUserSeat(LEG, prisma)).resolves.toBeUndefined();
      });

      it("`closed`: nada novo é aceito, mas dados e consulta seguem", async () => {
        vi.stubEnv("LEGISPRO_LEGACY_ENTITLEMENTS", "closed");
        try {
          await expect(assertUserSeat(LEG, prisma)).rejects.toMatchObject({
            status: 403,
          });
          const status = await tenantLimitStatus(LEG, prisma);
          const users = status.find((r) => r.resource === "users")!;
          expect(users.limit).toBe(0);
          expect(users.blocked).toBe(true);
          expect(status.find((r) => r.resource === "djenOabs")!.limit).toBe(1);
        } finally {
          vi.unstubAllEnvs();
        }
      });

      it("diagnóstico lista o escritório sem plano (só leitura) e não lista quem tem plano", async () => {
        const rows = await diagnoseLegacyTenants(prisma);
        const slugs = rows.map((r) => r.slug);
        expect(slugs).toContain(LEG);
        expect(slugs).not.toContain(A);
        expect(
          await prisma.tenant.findUnique({
            where: { id: LEG },
            select: { entitlements: true },
          }),
        ).toMatchObject({ entitlements: null });
      });

      it("regularização grava o plano informado, audita, e recusa quem já tem plano ou plano inválido", async () => {
        expect(
          await regularizeLegacyTenant(
            LEG,
            { modules: ["não-existe"] },
            prisma,
          ),
        ).toEqual({
          ok: false,
          reason: "INVALID_PLAN",
        });
        expect(
          await regularizeLegacyTenant(
            "sem-esse-slug",
            { modules: [] },
            prisma,
          ),
        ).toEqual({
          ok: false,
          reason: "NOT_FOUND",
        });
        const ok = await regularizeLegacyTenant(
          LEG,
          {
            modules: [],
            limits: { users: 2, storageGb: 1, activeProcesses: 10 },
          },
          prisma,
        );
        expect(ok).toEqual({ ok: true, outcome: "created" });
        vi.stubEnv("LEGISPRO_LEGACY_ENTITLEMENTS", "closed");
        try {
          await expect(assertUserSeat(LEG, prisma)).resolves.toBeUndefined();
        } finally {
          vi.unstubAllEnvs();
        }
        expect(
          await prisma.auditLog.count({
            where: { tenantId: LEG, action: "tenant.entitlements.sync" },
          }),
        ).toBe(1);
        expect(
          await regularizeLegacyTenant(LEG, { modules: [] }, prisma),
        ).toEqual({
          ok: false,
          reason: "ALREADY_REGULATED",
        });
      });
    });

    describe("modo somente leitura gravado pela ponte", () => {
      const apply = (mode: "normal" | "read_only", at: string) =>
        prisma.$transaction((tx) =>
          applyBridgeEntitlements(tx, {
            tenantId: B,
            next: {
              modules: ["essencial"],
              limits: { users: 5, storageGb: 1 },
            },
            mode,
            syncedAt: new Date(at),
            source: "entitlements",
          }),
        );
      const stored = async () =>
        (
          await prisma.tenant.findUniqueOrThrow({
            where: { id: B },
            select: { entitlements: true },
          })
        ).entitlements;

      it("grava read_only, audita e volta a normal; reenvio igual não regrava", async () => {
        expect(await apply("normal", "2026-12-01T10:00:00.000Z")).toBe(
          "unchanged",
        );
        expect(await apply("read_only", "2026-12-02T10:00:00.000Z")).toBe(
          "changed",
        );
        expect(commercialModeOf(await stored())).toBe("read_only");
        expect(await apply("read_only", "2026-12-02T11:00:00.000Z")).toBe(
          "unchanged",
        );
        // Envio atrasado (revisão antiga) não desfaz o somente leitura.
        expect(await apply("normal", "2026-12-01T12:00:00.000Z")).toBe("stale");
        expect(commercialModeOf(await stored())).toBe("read_only");
        expect(await apply("normal", "2026-12-03T10:00:00.000Z")).toBe(
          "changed",
        );
        expect(commercialModeOf(await stored())).toBe("normal");
        expect(
          await prisma.auditLog.count({
            where: { tenantId: B, action: "tenant.entitlements.sync" },
          }),
        ).toBe(2);
      });
    });
  },
);
