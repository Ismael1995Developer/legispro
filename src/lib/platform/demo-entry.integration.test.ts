/**
 * Feature-047.5 — escritório de demonstração dos afiliados e a entrada por
 * token `demo`, contra PostgreSQL REAL (TEST_DATABASE_URL; sem a variável a
 * suíte é pulada). `consumeDemoToken` e `supportSessionAllows` usam o
 * `prisma` global: rode com DATABASE_URL apontando para o mesmo banco.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { demoViewerEmail } from "./demo-config";
import { consumeDemoToken } from "./demo-entry";
import { provisionDemoTenant } from "./demo-tenant";
import { supportSessionAllows } from "./support-access";
import { signSupportToken } from "./support-token";

const SECRET = "d".repeat(40);

describe.skipIf(!isLocalDb)(
  "demonstração do afiliado (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const slug = `demo-${suffix}`;
    const realSlug = `real-${suffix}`;
    const realOwner = `dono-${suffix}@exemplo.com`;
    const now = new Date();
    const env = { LEGISPRO_DEMO_TENANT_SLUG: slug };
    const iat = Math.floor(now.getTime() / 1000);

    const token = (
      over: Partial<Parameters<typeof signSupportToken>[0]> = {},
    ) =>
      signSupportToken(
        {
          jti: randomUUID(),
          tenantSlug: slug,
          masterEmail: "afiliado:ABC123",
          iat,
          exp: iat + 60,
          purpose: "demo",
          ...over,
        },
        SECRET,
      );

    async function cleanTenant(s: string, emails: string[]) {
      const tenant = await prisma.tenant.findUnique({ where: { slug: s } });
      if (!tenant) return;
      const t = { tenantId: tenant.id };
      await prisma.supportEntry.deleteMany({ where: t });
      await prisma.hearing.deleteMany({ where: { process: t } });
      await prisma.deadline.deleteMany({ where: { process: t } });
      await prisma.process.deleteMany({ where: t });
      await prisma.client.deleteMany({ where: t });
      await prisma.legalActionStage.deleteMany({ where: t });
      await prisma.legalActionPipeline.deleteMany({ where: t });
      await prisma.tenantMembership.deleteMany({ where: t });
      await prisma.rolePermission.deleteMany({ where: { role: t } });
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
      await prisma.role.deleteMany({ where: t });
      await prisma.tenantUnit.deleteMany({ where: t });
      // O provisionamento passou a criar opções do sistema; sem isto a
      // limpeza esbarra na FK (achado ao rodar num banco _test isolado).
      await prisma.systemOption.deleteMany({ where: t });
      // A5.1A: cadastros garantem o departamento principal do escritório
      // (com auditoria da criação).
      await prisma.auditLog.deleteMany({ where: { tenantId: tenant.id } });
      await prisma.department.deleteMany({ where: { tenantId: tenant.id } });
      await prisma.tenant.delete({ where: { id: tenant.id } });
    }

    beforeAll(() => {
      vi.stubEnv("LEGISPRO_DEMO_TENANT_SLUG", slug);
      vi.stubEnv("PLATFORM_ADMIN_USER_IDS", "");
    });

    afterAll(async () => {
      vi.unstubAllEnvs();
      await cleanTenant(slug, [demoViewerEmail(slug)]);
      await cleanTenant(realSlug, [realOwner]);
      await prisma.$disconnect();
    });

    it("provisiona o escritório com dados fictícios; repetir não duplica", async () => {
      const first = await provisionDemoTenant(prisma, { slug, now });
      expect(first).toMatchObject({
        status: "PROVISIONED",
        tenantCreated: true,
        sampleDataCreated: true,
      });
      const again = await provisionDemoTenant(prisma, { slug, now });
      expect(again).toMatchObject({
        status: "PROVISIONED",
        tenantCreated: false,
        sampleDataCreated: false,
      });
      const tenantId = first.status === "PROVISIONED" ? first.tenantId : "";
      expect(await prisma.client.count({ where: { tenantId } })).toBe(6);
      expect(await prisma.process.count({ where: { tenantId } })).toBe(6);
      const viewer = await prisma.user.findUniqueOrThrow({
        where: { email: demoViewerEmail(slug) },
      });
      expect(viewer.mustChangePassword).toBe(false);
      expect(viewer.status).toBe("ACTIVE");
    });

    it("recusa usar um escritório de verdade como demonstração", async () => {
      const tenant = await prisma.tenant.create({
        data: { slug: realSlug, name: "Escritório real", status: "ACTIVE" },
      });
      const owner = await prisma.user.create({
        data: {
          name: "Dono",
          email: realOwner,
          passwordHash: "!",
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
        },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: tenant.id, userId: owner.id, role: "owner" },
      });
      expect(await provisionDemoTenant(prisma, { slug: realSlug })).toEqual({
        status: "NOT_A_DEMO_TENANT",
      });
      // nada foi anexado ao escritório real
      expect(
        await prisma.user.count({
          where: { email: demoViewerEmail(realSlug) },
        }),
      ).toBe(0);
    });

    it("entra uma vez só, como o visitante, gravando DEMO e o afiliado", async () => {
      const t = token();
      const r = await consumeDemoToken(t, SECRET, now, env);
      if (!r.ok) throw new Error(r.error);
      expect(r.user.email).toBe(demoViewerEmail(slug));
      const row = await prisma.supportEntry.findUniqueOrThrow({
        where: { id: r.entryId },
      });
      expect(row).toMatchObject({
        kind: "DEMO",
        masterEmail: "afiliado:ABC123",
      });
      expect(await consumeDemoToken(t, SECRET, now, env)).toEqual({
        ok: false,
        status: 409,
        error: "TOKEN_ALREADY_USED",
      });

      // a sessão vale para o visitante, e só para ele
      const claim = { tenantId: r.tenantId, entryId: r.entryId };
      expect(await supportSessionAllows(r.user.id, claim, now)).toBe(true);
      expect(await supportSessionAllows(r.user.id + 999_999, claim, now)).toBe(
        false,
      );
      // vencida, não vale
      expect(
        await supportSessionAllows(
          r.user.id,
          claim,
          new Date(now.getTime() + 2 * 60 * 60 * 1000),
        ),
      ).toBe(false);
      // trocar o escritório de demonstração encerra a sessão
      vi.stubEnv("LEGISPRO_DEMO_TENANT_SLUG", "outro-escritorio");
      expect(await supportSessionAllows(r.user.id, claim, now)).toBe(false);
      vi.stubEnv("LEGISPRO_DEMO_TENANT_SLUG", slug);
    });

    it("recusa token sem finalidade demo, de outro escritório, com segredo errado ou com a demo desligada", async () => {
      expect(
        await consumeDemoToken(token({ purpose: undefined }), SECRET, now, env),
      ).toMatchObject({ ok: false, error: "INVALID_TOKEN" });
      expect(
        await consumeDemoToken(
          token({ tenantSlug: realSlug }),
          SECRET,
          now,
          env,
        ),
      ).toMatchObject({ ok: false, status: 403, error: "NOT_DEMO_TENANT" });
      expect(
        await consumeDemoToken(token(), "x".repeat(40), now, env),
      ).toMatchObject({ ok: false, error: "INVALID_TOKEN" });
      expect(await consumeDemoToken(token(), SECRET, now, {})).toMatchObject({
        ok: false,
        status: 503,
        error: "DEMO_DISABLED",
      });
    });

    it("entrada de suporte não vale para quem não é Master (allowlist vazia)", async () => {
      const r = await consumeDemoToken(token(), SECRET, now, env);
      if (!r.ok) throw new Error(r.error);
      await prisma.supportEntry.update({
        where: { id: r.entryId },
        data: { kind: "SUPPORT" },
      });
      expect(
        await supportSessionAllows(
          r.user.id,
          { tenantId: r.tenantId, entryId: r.entryId },
          now,
        ),
      ).toBe(false);
    });
  },
);
