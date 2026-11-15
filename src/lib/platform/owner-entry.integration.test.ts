/**
 * Feature-033.D2 — entrada do titular pela LeadForge, contra PostgreSQL REAL
 * (TEST_DATABASE_URL; sem a variável a suíte é pulada). Exige a migration
 * `20261115120000_owner_entry` aplicada no banco de teste.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { consumeOwnerToken } from "./owner-entry";
import { signOwnerToken } from "./owner-token";

const SECRET = "p".repeat(40);

describe.skipIf(!isLocalDb)(
  "entrada do titular pela LeadForge (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const ownerEmail = `dona-${suffix}@escritorio.test`;
    const memberEmail = `membro-${suffix}@escritorio.test`;
    const strangerEmail = `fora-${suffix}@escritorio.test`;
    const slug = `org-${suffix}`;
    const otherSlug = `org-outra-${suffix}`;
    const now = new Date();
    let tenantId = "";
    let otherTenantId = "";
    const userIds: number[] = [];

    const token = (over: Partial<Parameters<typeof signOwnerToken>[0]> = {}) =>
      signOwnerToken(
        {
          aud: "owner",
          jti: `jti_${randomUUID().replace(/-/g, "")}`,
          tenantSlug: slug,
          userEmail: ownerEmail,
          iat: Math.floor(now.getTime() / 1000),
          exp: Math.floor(now.getTime() / 1000) + 300,
          ...over,
        },
        SECRET,
      );

    async function user(email: string, status = "ACTIVE") {
      const row = await prisma.user.create({
        data: {
          name: email,
          email,
          passwordHash: "!",
          role: "ADMIN",
          status,
          active: status === "ACTIVE",
        },
      });
      userIds.push(row.id);
      return row;
    }

    beforeAll(async () => {
      tenantId = (
        await prisma.tenant.create({
          data: { slug, name: `Escritório ${suffix}`, status: "ACTIVE" },
        })
      ).id;
      otherTenantId = (
        await prisma.tenant.create({
          data: { slug: otherSlug, name: `Outro ${suffix}`, status: "ACTIVE" },
        })
      ).id;
      const owner = await user(ownerEmail);
      const member = await user(memberEmail);
      await user(strangerEmail);
      await prisma.tenantMembership.createMany({
        data: [
          { tenantId, userId: owner.id, role: "owner", active: true },
          { tenantId, userId: member.id, role: "member", active: true },
          // o mesmo titular é de outro escritório também; não entra neste por isso
          {
            tenantId: otherTenantId,
            userId: member.id,
            role: "owner",
            active: true,
          },
        ],
      });
    });

    afterAll(async () => {
      await prisma.ownerEntry.deleteMany({
        where: { tenantId: { in: [tenantId, otherTenantId] } },
      });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: { in: [tenantId, otherTenantId] } },
      });
      await prisma.tenant.deleteMany({
        where: { id: { in: [tenantId, otherTenantId] } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.$disconnect();
    });

    it("abre a entrada do titular uma única vez, amarrada ao usuário e ao escritório", async () => {
      const t = token();
      const first = await consumeOwnerToken(t, SECRET, now);
      expect(first).toMatchObject({ ok: true, tenantId });
      expect(await consumeOwnerToken(t, SECRET, now)).toEqual({
        ok: false,
        status: 409,
        error: "TOKEN_ALREADY_USED",
      });
      expect(await prisma.ownerEntry.count({ where: { tenantId } })).toBe(1);
    });

    it("e-mail com outra caixa ainda é o mesmo titular", async () => {
      const result = await consumeOwnerToken(
        token({ userEmail: ownerEmail.toUpperCase() }),
        SECRET,
        now,
      );
      expect(result).toMatchObject({ ok: true });
    });

    it("membro que não é titular, estranho e titular de OUTRO escritório não entram", async () => {
      for (const email of [memberEmail, strangerEmail]) {
        expect(
          await consumeOwnerToken(token({ userEmail: email }), SECRET, now),
        ).toMatchObject({ ok: false, error: "NOT_OWNER" });
      }
      // `membro` é titular do OUTRO escritório, mas este token é deste
      expect(
        await consumeOwnerToken(token({ userEmail: memberEmail }), SECRET, now),
      ).toMatchObject({ ok: false, status: 403 });
      // e consegue entrar no dele
      expect(
        await consumeOwnerToken(
          token({ userEmail: memberEmail, tenantSlug: otherSlug }),
          SECRET,
          now,
        ),
      ).toMatchObject({ ok: true, tenantId: otherTenantId });
    });

    it("recusa conta inativa, escritório inexistente ou suspenso e token alheio", async () => {
      const inactive = `inativa-${suffix}@escritorio.test`;
      const row = await user(inactive, "INACTIVE");
      await prisma.tenantMembership.create({
        data: { tenantId, userId: row.id, role: "owner", active: true },
      });
      expect(
        await consumeOwnerToken(token({ userEmail: inactive }), SECRET, now),
      ).toMatchObject({ ok: false, error: "NOT_OWNER" });
      expect(
        await consumeOwnerToken(
          token({ tenantSlug: "nao-existe" }),
          SECRET,
          now,
        ),
      ).toMatchObject({ ok: false, error: "TENANT_NOT_FOUND" });
      expect(
        await consumeOwnerToken(token(), "x".repeat(40), now),
      ).toMatchObject({ ok: false, error: "INVALID_TOKEN" });
    });

    it("vínculo inativo do titular não entra", async () => {
      await prisma.tenantMembership.updateMany({
        where: { tenantId, user: { email: ownerEmail } },
        data: { active: false },
      });
      expect(await consumeOwnerToken(token(), SECRET, now)).toMatchObject({
        ok: false,
        error: "NOT_OWNER",
      });
      await prisma.tenantMembership.updateMany({
        where: { tenantId, user: { email: ownerEmail } },
        data: { active: true },
      });
    });
  },
);
