/**
 * Feature-030 — entrada de suporte do Master da LeadForge, contra PostgreSQL
 * REAL (TEST_DATABASE_URL; sem a variável a suíte é pulada).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { consumeSupportToken } from "./support-entry";
import { signSupportToken } from "./support-token";

const SECRET = "p".repeat(40);

describe.skipIf(!isLocalDb)(
  "entrada de suporte do Master (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const masterEmail = `master-${suffix}@leadforge.test`;
    const otherEmail = `outro-${suffix}@leadforge.test`;
    const slug = `escritorio-${suffix}`;
    let masterId = 0;
    let tenantId = "";
    const now = new Date();

    const token = (
      over: Partial<Parameters<typeof signSupportToken>[0]> = {},
    ) =>
      signSupportToken(
        {
          jti: `jti_${randomUUID().replace(/-/g, "")}`,
          tenantSlug: slug,
          masterEmail,
          iat: Math.floor(now.getTime() / 1000),
          exp: Math.floor(now.getTime() / 1000) + 60,
          ...over,
        },
        SECRET,
      );

    beforeAll(async () => {
      const master = await prisma.user.create({
        data: {
          name: "Master",
          email: masterEmail,
          passwordHash: "!",
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
        },
      });
      masterId = master.id;
      await prisma.user.create({
        data: {
          name: "Outro",
          email: otherEmail,
          passwordHash: "!",
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
        },
      });
      const tenant = await prisma.tenant.create({
        data: { slug, name: `Escritório ${suffix}`, status: "ACTIVE" },
      });
      tenantId = tenant.id;
      vi.stubEnv("PLATFORM_ADMIN_USER_IDS", String(masterId));
    });

    afterAll(async () => {
      vi.unstubAllEnvs();
      await prisma.supportEntry.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.user.deleteMany({
        where: { email: { in: [masterEmail, otherEmail] } },
      });
      await prisma.$disconnect();
    });

    it("abre a entrada uma única vez para o Master da plataforma", async () => {
      const t = token();
      const first = await consumeSupportToken(t, SECRET, now);
      expect(first).toMatchObject({ ok: true, tenantId });
      expect(await consumeSupportToken(t, SECRET, now)).toEqual({
        ok: false,
        status: 409,
        error: "TOKEN_ALREADY_USED",
      });
      expect(await prisma.supportEntry.count({ where: { tenantId } })).toBe(1);
    });

    it("recusa quem não está na allowlist, escritório inexistente e token alheio", async () => {
      expect(
        await consumeSupportToken(
          token({ masterEmail: otherEmail }),
          SECRET,
          now,
        ),
      ).toMatchObject({ ok: false, error: "NOT_PLATFORM_MASTER" });
      expect(
        await consumeSupportToken(
          token({ tenantSlug: "nao-existe" }),
          SECRET,
          now,
        ),
      ).toMatchObject({ ok: false, error: "TENANT_NOT_FOUND" });
      expect(
        await consumeSupportToken(token(), "x".repeat(40), now),
      ).toMatchObject({ ok: false, error: "INVALID_TOKEN" });
    });

    it("token de demonstração não abre suporte, nem com e-mail de Master (047.5)", async () => {
      expect(
        await consumeSupportToken(token({ purpose: "demo" }), SECRET, now),
      ).toMatchObject({ ok: false, error: "INVALID_TOKEN" });
    });

    it("a entrada de suporte fica gravada como SUPPORT", async () => {
      const r = await consumeSupportToken(token(), SECRET, now);
      if (!r.ok) throw new Error(r.error);
      const row = await prisma.supportEntry.findUniqueOrThrow({
        where: { id: r.entryId },
      });
      expect(row.kind).toBe("SUPPORT");
    });
  },
);
