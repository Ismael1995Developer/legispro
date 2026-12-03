/**
 * A5.6 — controle obrigatório de planos e cotas. Dados sintéticos, banco de
 * teste descartável. Cobre o que o BUG-002 não cobria: plano Essencial com 1
 * usuário, armazenamento concorrente, consumo excedente (downgrade), ponte
 * fora de ordem/idempotente/auditada, isolamento entre escritórios.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createUser, updateUser } from "@/lib/users/repository";
import {
  createTemplate,
  updateTemplate,
} from "@/lib/documentos/template-repository";
import { withStorageReservation } from "@/lib/modules/quotas";
import { applyBridgeEntitlements } from "@/lib/modules/bridge-sync";
import { tenantLimitStatus } from "@/lib/modules/limits";
import { PUT as putEntitlements } from "@/app/api/platform/tenants/[slug]/entitlements/route";

// Segredo descartável: gerado a cada execução, nunca versionado.
const SECRET = randomBytes(16).toString("hex");
const SYNTHETIC_PASSWORD = randomBytes(12).toString("hex");

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "A5.6 — planos, cotas e ponte (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `a56-${Date.now()}`;
    const T = {
      essencial: `t-ess-${suffix}`,
      addon: `t-add-${suffix}`,
      pendente: `t-pen-${suffix}`,
      excedente: `t-exc-${suffix}`,
      storage: `t-sto-${suffix}`,
      outro: `t-out-${suffix}`,
      legado: `t-leg-${suffix}`,
    };
    const owners: Record<string, number> = {};
    const limits = (l: Record<string, number>) => ({
      modules: ["essencial"],
      limits: l,
    });

    const seed = async (
      key: keyof typeof T,
      entitlements: unknown,
      ownerOnly = true,
    ) => {
      await prisma.tenant.create({
        data: {
          id: T[key],
          slug: T[key],
          name: T[key],
          entitlements: entitlements as never,
        },
      });
      const u = await prisma.user.create({
        data: {
          name: `Titular ${key}`,
          email: `owner-${key}-${suffix}@example.test`,
          passwordHash: "x",
          role: "ADMIN",
        },
        select: { id: true },
      });
      owners[key] = u.id;
      if (ownerOnly) {
        await prisma.tenantMembership.create({
          data: { tenantId: T[key], userId: u.id, role: "owner", active: true },
        });
      }
    };

    beforeAll(async () => {
      process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
      await seed("essencial", limits({ users: 1, storageGb: 2 }));
      await seed("addon", limits({ users: 1 }));
      await seed("pendente", { modules: ["essencial"] }); // sem cota enviada
      await seed("excedente", limits({ users: 3 }));
      await seed("storage", limits({ storageGb: 1 }));
      await seed("outro", limits({ users: 1 }));
      await seed("legado", null);
    });

    afterAll(async () => {
      const tenantId = { in: Object.values(T) };
      await prisma.documentTemplate.deleteMany({ where: { tenantId } });
      const users = await prisma.user.findMany({
        where: { email: { endsWith: `${suffix}@example.test` } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      await prisma.auditLog.deleteMany({
        where: { OR: [{ actorId: { in: ids } }, { tenantId }] },
      });
      await prisma.userPermissionOverride
        .deleteMany({ where: { userId: { in: ids } } })
        .catch(() => {});
      await prisma.tenantMembership.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      await prisma.department.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    const newUser = (
      key: keyof typeof T,
      tag: string,
      status: "ACTIVE" | "INVITED" = "ACTIVE",
    ) =>
      createUser(
        {
          name: `Usuário ${tag}`,
          email: `${tag}-${key}-${suffix}@example.test`,
          status,
          password: SYNTHETIC_PASSWORD,
          additionalDepartmentIds: [],
          permissions: [],
        } as never,
        owners[key],
        T[key],
        "ADMIN",
      );
    const seats = (key: keyof typeof T) =>
      prisma.tenantMembership.count({
        where: { tenantId: T[key], active: true },
      });

    /* ------------------------------ usuários ------------------------------ */

    it("Essencial com 1 usuário: o segundo cadastro é recusado (403) e nada é gravado", async () => {
      expect(await seats("essencial")).toBe(1);
      await expect(newUser("essencial", "segundo")).rejects.toMatchObject({
        status: 403,
      });
      expect(await seats("essencial")).toBe(1);
      expect(
        await prisma.user.count({
          where: { email: `segundo-essencial-${suffix}@example.test` },
        }),
      ).toBe(0);
    });

    it("Essencial: 6 cadastros simultâneos acima da cota → nenhum entra", async () => {
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, (_, i) => newUser("essencial", `p${i}`)),
      );
      expect(results.every((r) => r.status === "rejected")).toBe(true);
      expect(await seats("essencial")).toBe(1);
    });

    it("convite (INVITED) também ocupa vaga e respeita a cota", async () => {
      await expect(
        newUser("essencial", "convite", "INVITED"),
      ).rejects.toMatchObject({ status: 403 });
      expect(await seats("essencial")).toBe(1);
    });

    it("pagamento pendente/estornado (ponte sem cotas): não libera usuário nenhum", async () => {
      await expect(newUser("pendente", "x")).rejects.toMatchObject({
        status: 403,
      });
      expect(await seats("pendente")).toBe(1);
    });

    it("extra pago e confirmado soma 1 vaga; reenvio idêntico não soma de novo", async () => {
      const push = (users: number, syncedAt: Date) =>
        prisma.$transaction((tx) =>
          applyBridgeEntitlements(tx, {
            tenantId: T.addon,
            next: { modules: ["essencial"], limits: { users } },
            syncedAt,
            source: "entitlements",
          }),
        );
      await expect(newUser("addon", "a1")).rejects.toMatchObject({
        status: 403,
      });
      const t1 = new Date(Date.now() - 60_000);
      expect(await push(2, t1)).toBe("changed");
      expect(await push(2, t1)).toBe("unchanged"); // evento repetido
      expect(await push(2, t1)).toBe("unchanged");
      const ok = await newUser("addon", "a1");
      expect(ok.userId).toBeGreaterThan(0);
      await expect(newUser("addon", "a2")).rejects.toMatchObject({
        status: 403,
      });
      expect(await seats("addon")).toBe(2);
    });

    it("ponte fora de ordem: envio mais antigo (extra já vencido) não desfaz o estado novo", async () => {
      const newer = new Date(Date.now() - 30_000);
      const older = new Date(Date.now() - 50_000);
      // estado atual: 2 vagas (t1 = -60s). Chega o mais novo com 1 vaga (extra venceu).
      const apply = (users: number, at: Date) =>
        prisma.$transaction((tx) =>
          applyBridgeEntitlements(tx, {
            tenantId: T.addon,
            next: { modules: ["essencial"], limits: { users } },
            syncedAt: at,
            source: "entitlements",
          }),
        );
      expect(await apply(1, newer)).toBe("changed");
      // um envio atrasado com 5 vagas NÃO pode devolver a cota
      expect(await apply(5, older)).toBe("stale");
      const t = await prisma.tenant.findUnique({
        where: { id: T.addon },
        select: { entitlements: true },
      });
      expect(
        (t?.entitlements as { limits: { users: number } }).limits.users,
      ).toBe(1);
      await expect(newUser("addon", "a3")).rejects.toMatchObject({
        status: 403,
      });
    });

    it("mudança de plano pela ponte gera auditoria; reenvio idêntico não duplica", async () => {
      const rows = await prisma.auditLog.findMany({
        where: { tenantId: T.addon, action: "tenant.entitlements.sync" },
        orderBy: { id: "asc" },
      });
      // null→... não: o tenant já nascia com plano; 2 mudanças reais (1→2, 2→1)
      expect(rows).toHaveLength(2);
      const last = rows[1].changes as {
        before: { limits: { users: number } };
        after: { limits: { users: number } };
      };
      expect(last.before.limits.users).toBe(2);
      expect(last.after.limits.users).toBe(1);
    });

    /* ----------------------- consumo excedente / downgrade ----------------------- */

    it("downgrade com consumo excedente: preserva dados e acessos, bloqueia crescimento e libera ao desativar", async () => {
      // 3 vagas: titular + 2 usuários
      const u1 = await newUser("excedente", "e1");
      const u2 = await newUser("excedente", "e2");
      expect(await seats("excedente")).toBe(3);

      // downgrade para 1 vaga (ponte) — consumo 3 > cota 1
      await prisma.tenant.update({
        where: { id: T.excedente },
        data: { entitlements: limits({ users: 1 }) },
      });
      const [st] = (await tenantLimitStatus(T.excedente)).filter(
        (s) => s.resource === "users",
      );
      expect(st).toMatchObject({
        limit: 1,
        used: 3,
        remaining: 0,
        over: true,
        blocked: true,
      });

      // nada foi apagado nem desativado
      expect(await seats("excedente")).toBe(3);
      const statuses = await prisma.user.findMany({
        where: { id: { in: [u1.userId, u2.userId] } },
        select: { status: true },
      });
      expect(statuses.every((s) => s.status === "ACTIVE")).toBe(true);

      // crescer é recusado
      await expect(newUser("excedente", "e3")).rejects.toMatchObject({
        status: 403,
      });

      // liberar capacidade continua possível mesmo acima da cota
      const detail = await prisma.user.findUnique({
        where: { id: u2.userId },
      });
      await updateUser(
        u2.userId,
        {
          name: detail!.name,
          email: detail!.email,
          status: "INACTIVE",
          additionalDepartmentIds: [],
          permissions: [],
        } as never,
        owners.excedente,
        "ADMIN",
        T.excedente,
      );
      const [after] = (await tenantLimitStatus(T.excedente)).filter(
        (s) => s.resource === "users",
      );
      expect(after).toMatchObject({ used: 2, over: true, blocked: true });
      // reativar acima da cota segue recusado
      await expect(
        updateUser(
          u2.userId,
          {
            name: detail!.name,
            email: detail!.email,
            status: "ACTIVE",
            additionalDepartmentIds: [],
            permissions: [],
          } as never,
          owners.excedente,
          "ADMIN",
          T.excedente,
        ),
      ).rejects.toMatchObject({ status: 403 });
    });

    /* ------------------------------ armazenamento ------------------------------ */

    it("armazenamento: reservas simultâneas respeitam o teto em bytes (3 de 8 cabem)", async () => {
      const cap = 3_500;
      const chunk = "x".repeat(1_000);
      const results = await Promise.allSettled(
        Array.from({ length: 8 }, (_, i) =>
          withStorageReservation(
            T.storage,
            1_000,
            async (tx) => {
              // Alarga a janela entre "conferir" e "gravar": sem a trava,
              // todos leem o mesmo uso antigo.
              await new Promise((r) => setTimeout(r, 40));
              return tx.documentTemplate.create({
                data: {
                  name: `m${i}`,
                  type: "outros",
                  content: chunk,
                  variables: [],
                  tenantId: T.storage,
                },
              });
            },
            cap,
          ),
        ),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
      const rejected = results.filter((r) => r.status === "rejected");
      expect(rejected).toHaveLength(5);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
        status: 403,
      });
      expect(
        await prisma.documentTemplate.count({ where: { tenantId: T.storage } }),
      ).toBe(3);
    });

    it("armazenamento pelo caminho real: sem cota enviada (0 GB) recusa o modelo", async () => {
      await expect(
        createTemplate(
          {
            name: "Modelo sintético",
            type: "outros",
            content: "conteúdo sintético do modelo",
            isActive: true,
          } as never,
          T.pendente,
        ),
      ).rejects.toMatchObject({ status: 403 });
    });

    it("armazenamento: acima da cota, reduzir conteúdo é permitido e aumentar não", async () => {
      // cota de 1 GB, uso 3 KB: força "acima" trocando para 0 GB
      const tpl = await prisma.documentTemplate.findFirst({
        where: { tenantId: T.storage },
      });
      await prisma.tenant.update({
        where: { id: T.storage },
        data: { entitlements: limits({ storageGb: 0 }) },
      });
      await expect(
        updateTemplate(tpl!.id, T.storage, {
          content: "y".repeat(2_000),
        } as never),
      ).rejects.toMatchObject({ status: 403 });
      const shrunk = await updateTemplate(tpl!.id, T.storage, {
        content: "z".repeat(50),
      } as never);
      expect(shrunk.content).toHaveLength(50);
    });

    /* --------------------------- isolamento e legado --------------------------- */

    it("isolamento: o consumo de um escritório não ocupa a cota de outro", async () => {
      // 'essencial' está cheio; 'outro' tem 1 vaga com o titular e também fica cheio
      // — e cada um continua independente quando um deles ganha vaga.
      await prisma.tenant.update({
        where: { id: T.outro },
        data: { entitlements: limits({ users: 2 }) },
      });
      await newUser("outro", "o1");
      expect(await seats("outro")).toBe(2);
      expect(await seats("essencial")).toBe(1);
      await expect(newUser("essencial", "o2")).rejects.toMatchObject({
        status: 403,
      });
      const outroStatus = await tenantLimitStatus(T.outro);
      const essStatus = await tenantLimitStatus(T.essencial);
      expect(outroStatus.find((s) => s.resource === "users")?.used).toBe(2);
      expect(essStatus.find((s) => s.resource === "users")?.used).toBe(1);
    });

    it("escritório sem plano gravado (legado) fica sem teto — decisão pendente, não regressão", async () => {
      const st = await tenantLimitStatus(T.legado);
      expect(st.find((s) => s.resource === "users")).toMatchObject({
        limit: null,
        blocked: false,
      });
    });

    /* ----------------------------- ponte HTTP (rota) ----------------------------- */

    const put = (slug: string, body: unknown, secret?: string) =>
      putEntitlements(
        new NextRequest(
          `http://localhost/api/platform/tenants/${slug}/entitlements`,
          {
            method: "PUT",
            headers: {
              "content-type": "application/json",
              ...(secret ? { "x-platform-secret": secret } : {}),
            },
            body: JSON.stringify(body),
          },
        ),
        { params: Promise.resolve({ slug }) },
      );

    it("ponte HTTP: sem segredo 401; tenant de outro slug não é alterado", async () => {
      const r = await put(T.outro, { modules: [] }, "errado");
      expect(r.status).toBe(401);
      const r2 = await put("nao-existe-" + suffix, { modules: [] }, SECRET);
      expect(r2.status).toBe(404);
    });

    it("ponte HTTP: corpo inválido não toca o último estado confiável", async () => {
      const before = await prisma.tenant.findUnique({
        where: { id: T.outro },
        select: { entitlements: true },
      });
      const r = await put(
        T.outro,
        { modules: ["essencial"], limits: { users: -5, ilimitado: 1 } },
        SECRET,
      );
      expect(r.status).toBe(400);
      const after = await prisma.tenant.findUnique({
        where: { id: T.outro },
        select: { entitlements: true },
      });
      expect(after?.entitlements).toEqual(before?.entitlements);
    });

    it("ponte HTTP: envio atrasado responde 200 e é ignorado; envio novo vale", async () => {
      const now = Date.now();
      const r1 = await put(
        T.outro,
        {
          modules: ["essencial"],
          limits: { users: 4 },
          syncedAt: new Date(now - 10_000).toISOString(),
        },
        SECRET,
      );
      expect(r1.status).toBe(200);
      const r2 = await put(
        T.outro,
        {
          modules: ["essencial"],
          limits: { users: 50 },
          syncedAt: new Date(now - 20_000).toISOString(),
        },
        SECRET,
      );
      expect(r2.status).toBe(200);
      expect(await r2.json()).toMatchObject({ ignored: "STALE" });
      const t = await prisma.tenant.findUnique({
        where: { id: T.outro },
        select: { entitlements: true },
      });
      expect(
        (t?.entitlements as { limits: { users: number } }).limits.users,
      ).toBe(4);
    });
  },
);
