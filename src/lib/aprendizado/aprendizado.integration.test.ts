/**
 * Guia Inteligente contra PostgreSQL REAL (TEST_DATABASE_URL, banco
 * descartÃ¡vel; sem a variÃ¡vel a suÃ­te Ã© pulada).
 *
 * Cobre: persistÃªncia por escritÃ³rio + pessoa + identificador + versÃ£o,
 * isolamento entre escritÃ³rios e entre pessoas, Entendi idempotente,
 * orientaÃ§Ã£o desconhecida recusada, ativar/desativar, reinÃ­cio da prÃ³pria
 * pessoa, reinÃ­cio do escritÃ³rio por contrataÃ§Ã£o confirmada e as situaÃ§Ãµes que
 * NÃƒO reiniciam (renovaÃ§Ã£o, pagamento duplicado, falha de pagamento,
 * reprocessamento), inclusive sob concorrÃªncia.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.TEST_DATABASE_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { guideId } from "./guides";
import {
  LearningError,
  bumpTenantEpoch,
  getLearning,
  markUnderstood,
  presentGuidesForNewModules,
  resetUserLearning,
  setEnabled,
} from "./repository";
import {
  applyAccessAndRegisterHiring,
  noteAccessWithoutHiring,
} from "./hiring";
import type { AccessValue } from "@/lib/platform/access-block";

describe.skipIf(!isLocalDb)(
  "Guia Inteligente â€” aprendizado (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const s = randomUUID().slice(0, 8);
    const A = `guia-a-${s}`;
    const B = `guia-b-${s}`;
    const u: Record<string, number> = {};
    const KEY = "departamentos.gestores";
    const OTHER = "acoes.quadro";

    async function user(key: string, tenants: string[]) {
      u[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: `${key}-${s}@exemplo.com`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: tenants.map((tenantId) => ({ tenantId, active: true })),
            },
          },
        })
      ).id;
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      await user("ana", [A]);
      await user("beto", [A]);
      await user("multi", [A, B]);
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.learningProgress.deleteMany({ where: { tenantId: id } });
        await prisma.learningPreference.deleteMany({ where: { tenantId: id } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: id },
        });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
      }
      await prisma.user.deleteMany({
        where: { id: { in: Object.values(u) } },
      });
      for (const id of [A, B]) await prisma.tenant.delete({ where: { id } });
      await prisma.$disconnect();
    });

    it("padrÃ£o: orientaÃ§Ãµes ligadas, nada entendido, ciclo 0", async () => {
      expect(await getLearning(A, u.ana)).toEqual({
        enabled: true,
        epoch: 0,
        understood: [],
      });
    });

    it("persiste o Entendi por escritÃ³rio, pessoa, identificador e versÃ£o", async () => {
      await markUnderstood(A, u.ana, KEY, 1);
      const rows = await prisma.learningProgress.findMany({
        where: { tenantId: A, userId: u.ana },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        tenantId: A,
        userId: u.ana,
        guideKey: KEY,
        guideVersion: 1,
        epoch: 0,
      });
      expect((await getLearning(A, u.ana)).understood).toEqual([
        guideId(KEY, 1),
      ]);
    });

    it("Entendi Ã© idempotente: repetir nÃ£o duplica nem muda o momento", async () => {
      const before = await prisma.learningProgress.findFirstOrThrow({
        where: { tenantId: A, userId: u.ana, guideKey: KEY },
      });
      // Duplo clique: chamadas simultÃ¢neas nÃ£o falham nem duplicam.
      await Promise.all([
        markUnderstood(A, u.ana, KEY, 1),
        markUnderstood(A, u.ana, KEY, 1),
        markUnderstood(A, u.ana, KEY, 1),
      ]);
      await markUnderstood(A, u.ana, KEY, 1);
      const after = await prisma.learningProgress.findMany({
        where: { tenantId: A, userId: u.ana, guideKey: KEY },
      });
      expect(after).toHaveLength(1);
      expect(after[0].understoodAt).toEqual(before.understoodAt);
    });

    it("duplo clique no primeiro Entendi: simultÃ¢neo, sem erro e uma linha sÃ³", async () => {
      await Promise.all(
        Array.from({ length: 6 }, () =>
          markUnderstood(A, u.beto, "permissoes.escopos", 1),
        ),
      );
      expect(
        await prisma.learningProgress.count({
          where: {
            tenantId: A,
            userId: u.beto,
            guideKey: "permissoes.escopos",
          },
        }),
      ).toBe(1);
      await prisma.learningProgress.deleteMany({
        where: { tenantId: A, userId: u.beto, guideKey: "permissoes.escopos" },
      });
    });

    it("isolamento: outra pessoa e outro escritÃ³rio nÃ£o veem esse progresso", async () => {
      expect((await getLearning(A, u.beto)).understood).toEqual([]);
      // Mesma pessoa, outro escritÃ³rio: progresso prÃ³prio.
      expect((await getLearning(B, u.multi)).understood).toEqual([]);
      await markUnderstood(B, u.multi, OTHER, 1);
      expect((await getLearning(B, u.multi)).understood).toEqual([
        guideId(OTHER, 1),
      ]);
      expect((await getLearning(A, u.multi)).understood).toEqual([]);
      // A gravaÃ§Ã£o em B nÃ£o vazou para A.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, guideKey: OTHER },
        }),
      ).toBe(0);
    });

    it("recusa orientaÃ§Ã£o que nÃ£o existe no catÃ¡logo (chave ou versÃ£o)", async () => {
      await expect(markUnderstood(A, u.ana, "nao.existe", 1)).rejects.toThrow(
        LearningError,
      );
      await expect(markUnderstood(A, u.ana, KEY, 99)).rejects.toMatchObject({
        status: 400,
      });
      await expect(markUnderstood(A, u.ana, KEY, 1.5)).rejects.toThrow(
        LearningError,
      );
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, guideKey: "nao.existe" },
        }),
      ).toBe(0);
    });

    it("ativar e desativar Ã© por pessoa e escritÃ³rio", async () => {
      await setEnabled(A, u.ana, false);
      expect((await getLearning(A, u.ana)).enabled).toBe(false);
      expect((await getLearning(A, u.beto)).enabled).toBe(true);
      await setEnabled(A, u.ana, false);
      expect(
        await prisma.learningPreference.count({
          where: { tenantId: A, userId: u.ana },
        }),
      ).toBe(1);
      await setEnabled(A, u.ana, true);
      expect((await getLearning(A, u.ana)).enabled).toBe(true);
    });

    it("reiniciar a prÃ³pria pessoa apaga sÃ³ o progresso dela e religa as orientaÃ§Ãµes", async () => {
      await markUnderstood(A, u.beto, KEY, 1);
      await setEnabled(A, u.ana, false);
      const result = await resetUserLearning(A, u.ana);
      expect(result.cleared).toBeGreaterThanOrEqual(1);
      expect(await getLearning(A, u.ana)).toMatchObject({
        enabled: true,
        understood: [],
      });
      // Beto nÃ£o foi tocado; nem o progresso de Multi em B.
      expect((await getLearning(A, u.beto)).understood).toEqual([
        guideId(KEY, 1),
      ]);
      expect((await getLearning(B, u.multi)).understood).toEqual([
        guideId(OTHER, 1),
      ]);
      // Reiniciar de novo nÃ£o muda nada.
      expect((await resetUserLearning(A, u.ana)).cleared).toBe(0);
    });

    it("reinÃ­cio do escritÃ³rio: todos voltam ao comeÃ§o, a preferÃªncia fica, nada Ã© apagado", async () => {
      await markUnderstood(A, u.ana, KEY, 1);
      await setEnabled(A, u.beto, false);
      expect(await bumpTenantEpoch(A, "teste")).toBe(1);
      expect(await getLearning(A, u.ana)).toMatchObject({
        epoch: 1,
        understood: [],
      });
      expect(await getLearning(A, u.beto)).toMatchObject({
        epoch: 1,
        understood: [],
        enabled: false, // quem desligou continua sem as orientaÃ§Ãµes
      });
      // O escritÃ³rio B nÃ£o foi reiniciado.
      expect(await getLearning(B, u.multi)).toMatchObject({
        epoch: 0,
        understood: [guideId(OTHER, 1)],
      });
      // O registro antigo continua gravado (auditÃ¡vel), sÃ³ deixou de valer.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, userId: u.ana, epoch: 0 },
        }),
      ).toBe(1);
    });

    it("depois do reinÃ­cio, o Entendi vale de novo no ciclo novo", async () => {
      await markUnderstood(A, u.ana, KEY, 1);
      expect((await getLearning(A, u.ana)).understood).toEqual([
        guideId(KEY, 1),
      ]);
      expect(
        await prisma.learningProgress.findFirstOrThrow({
          where: { tenantId: A, userId: u.ana, guideKey: KEY },
        }),
      ).toMatchObject({ epoch: 1 });
      // Ainda uma linha sÃ³ para esta chave+versÃ£o.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, userId: u.ana, guideKey: KEY },
        }),
      ).toBe(1);
    });
  },
);

describe.skipIf(!isLocalDb)(
  "Guia Inteligente â€” reinÃ­cio por contrataÃ§Ã£o confirmada (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const s = randomUUID().slice(0, 8);
    const T = `guia-h-${s}`;
    let userId = 0;

    const epoch = async () => (await getLearning(T, userId)).epoch;
    const block = async () =>
      (await prisma.tenant.findUniqueOrThrow({ where: { id: T } })).accessBlock;

    beforeAll(async () => {
      await prisma.tenant.create({ data: { id: T, slug: T, name: T } });
      userId = (
        await prisma.user.create({
          data: {
            name: "titular",
            email: `titular-${s}@exemplo.com`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
            tenantMemberships: { create: { tenantId: T, active: true } },
          },
        })
      ).id;
    });

    afterAll(async () => {
      await prisma.learningProgress.deleteMany({ where: { tenantId: T } });
      await prisma.tenantLearningState.deleteMany({ where: { tenantId: T } });
      await prisma.tenantMembership.deleteMany({ where: { tenantId: T } });
      await prisma.user.delete({ where: { id: userId } });
      await prisma.tenant.delete({ where: { id: T } });
      await prisma.$disconnect();
    });

    // ContrataÃ§Ã£o confirmada: identificador estÃ¡vel + momento da confirmaÃ§Ã£o.
    const hire = (id: string, confirmedAt: string) => ({ id, confirmedAt });
    const C1 = hire("assinatura-0001", "2026-03-01T12:00:00.000Z");
    const C2 = hire("assinatura-0002", "2026-09-01T12:00:00.000Z");
    const C3 = hire("assinatura-0003", "2026-11-01T12:00:00.000Z");
    const send = (access: AccessValue, hiring?: unknown) =>
      applyAccessAndRegisterHiring(prisma, T, access, hiring);
    const last = () =>
      prisma.tenantLearningState.findUnique({ where: { tenantId: T } });

    it("sem 'hiring' nada reinicia, mesmo bloqueado â†’ ativo (regularizaÃ§Ã£o de pagamento)", async () => {
      await markUnderstood(T, userId, "acoes.quadro", 1);
      await send("awaiting_payment");
      expect(await block()).toBe("awaiting_payment");
      expect((await send("active")).learningReset).toBe(false);
      expect(await block()).toBeNull();
      await send("suspended_refund");
      expect((await send("active")).learningReset).toBe(false);
      expect(await epoch()).toBe(0);
      expect((await getLearning(T, userId)).understood).toHaveLength(1);
    });

    it("'hiring' malformado, futuro distante ou com acesso bloqueado Ã© ignorado", async () => {
      const bad: unknown[] = [
        "texto",
        { id: "curto", confirmedAt: C1.confirmedAt },
        { id: C1.id },
        { id: C1.id, confirmedAt: "ontem" },
        { id: C1.id, confirmedAt: "2999-01-01T00:00:00.000Z" },
        { id: 7, confirmedAt: C1.confirmedAt },
        null,
      ];
      for (const h of bad) expect((await send("active", h)).outcome).toBeNull();
      expect((await send("awaiting_payment", C1)).outcome).toBeNull();
      expect((await last())?.lastHiringId ?? null).toBeNull();
    });

    it("assinatura antiga que recebe 'hiring' pela primeira vez (confirmada ANTES de o LegisPro vÃª-la em teste): sÃ³ registra, preserva o aprendizado", async () => {
      expect(await send("active", C1)).toEqual({
        learningReset: false,
        outcome: "RECORDED",
      });
      expect(await last()).toMatchObject({ epoch: 0, lastHiringId: C1.id });
      expect((await getLearning(T, userId)).understood).toHaveLength(1);
    });

    it("renovaÃ§Ã£o, regularizaÃ§Ã£o, reenvio e pagamento duplicado (mesmo id): preservam", async () => {
      for (let i = 0; i < 4; i++) {
        expect((await send("active", C1)).outcome).toBe("UNCHANGED");
      }
      // Pagamento em atraso e depois regularizado: o id Ã© o mesmo.
      await send("awaiting_payment", C1);
      expect((await send("active", C1)).learningReset).toBe(false);
      expect(await epoch()).toBe(0);
    });

    it("nova contrataÃ§Ã£o (outro id, confirmaÃ§Ã£o mais recente): reinicia uma vez e mantÃ©m a preferÃªncia", async () => {
      await setEnabled(T, userId, false);
      expect(await send("active", C2)).toEqual({
        learningReset: true,
        outcome: "RESET",
      });
      expect(await getLearning(T, userId)).toMatchObject({
        epoch: 1,
        understood: [],
        enabled: false,
      });
      const state = await last();
      expect(state).toMatchObject({
        epoch: 1,
        lastHiringId: C2.id,
        resetReason: "hiring_confirmed",
      });
      expect(state!.lastHiringAt).toEqual(new Date(C2.confirmedAt));
      expect((await send("active", C2)).outcome).toBe("UNCHANGED");
      await setEnabled(T, userId, true);
    });

    it("evento fora de ordem (contrataÃ§Ã£o antiga chegando depois) Ã© ignorado", async () => {
      expect((await send("active", C1)).outcome).toBe("STALE");
      expect(await epoch()).toBe(1);
      expect((await last())!.lastHiringId).toBe(C2.id);
      // Mesmo instante, id diferente: tambÃ©m nÃ£o reinicia (nÃ£o hÃ¡ ordem).
      const twin = hire("assinatura-gemea", C2.confirmedAt);
      expect((await send("active", twin)).outcome).toBe("STALE");
      expect(await epoch()).toBe(1);
    });

    it("chamadas simultÃ¢neas da mesma nova contrataÃ§Ã£o reiniciam uma vez sÃ³", async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, () => send("active", C3)),
      );
      expect(results.filter((r) => r.learningReset)).toHaveLength(1);
      expect(await epoch()).toBe(2);
    });

    it("escritÃ³rio anterior ao identificador: o primeiro id sÃ³ registra", async () => {
      await prisma.tenantLearningState.update({
        where: { tenantId: T },
        data: { lastHiringId: null, lastHiringAt: null },
      });
      const r = await send(
        "active",
        hire("assinatura-0004", "2026-12-01T10:00:00.000Z"),
      );
      expect(r.outcome).toBe("RECORDED");
      expect(await epoch()).toBe(2);
    });

    it("upgrade: mÃ³dulo novo reapresenta sÃ³ as orientaÃ§Ãµes que dependem dele", async () => {
      await markUnderstood(T, userId, "oab.distribuicao", 1);
      await markUnderstood(T, userId, "acoes.quadro", 1);
      const r = await presentGuidesForNewModules(T, ["sij"]);
      expect([...r.guides].sort()).toEqual([
        "monitoramento.processos-identificados",
        "oab.distribuicao",
      ]);
      const understood = JSON.stringify(
        (await getLearning(T, userId)).understood,
      );
      expect(understood).not.toContain("oab.distribuicao");
      expect(understood).toContain("acoes.quadro");
      // MÃ³dulo sem orientaÃ§Ã£o prÃ³pria: nada acontece. Repetir Ã© inofensivo.
      expect(await presentGuidesForNewModules(T, ["honorarios"])).toEqual({
        guides: [],
        cleared: 0,
      });
      expect((await presentGuidesForNewModules(T, ["sij"])).cleared).toBe(0);
    });

    it("primeira contrataÃ§Ã£o DEPOIS do teste (confirmada apÃ³s o Ãºltimo envio sem hiring): reinicia uma Ãºnica vez; preferÃªncia preservada", async () => {
      const T2 = `${T}-trial`;
      await prisma.tenant.create({ data: { id: T2, slug: T2, name: T2 } });
      try {
        await markUnderstood(T2, userId, "acoes.quadro", 1);
        await setEnabled(T2, userId, false);
        // Teste: a ponte traz o escritÃ³rio ativo, sem contrataÃ§Ã£o, em 01/12.
        await noteAccessWithoutHiring(
          prisma,
          T2,
          new Date("2026-12-01T10:00:00.000Z"),
        );
        await noteAccessWithoutHiring(
          prisma,
          T2,
          new Date("2026-12-02T10:00:00.000Z"),
        );
        // Pagamento confirmado depois (02/12 15:00): primeira contrataÃ§Ã£o.
        const first = hire("assinatura-trial-01", "2026-12-02T15:00:00.000Z");
        expect(
          await applyAccessAndRegisterHiring(prisma, T2, "active", first),
        ).toEqual({
          learningReset: true,
          outcome: "RESET",
        });
        expect(await getLearning(T2, userId)).toMatchObject({
          epoch: 1,
          understood: [],
          enabled: false,
        });
        // Reenvio, renovaÃ§Ã£o e regularizaÃ§Ã£o (mesmo id): nada mais reinicia.
        for (let i = 0; i < 3; i++) {
          expect(
            (await applyAccessAndRegisterHiring(prisma, T2, "active", first))
              .outcome,
          ).toBe("UNCHANGED");
        }
        expect((await getLearning(T2, userId)).epoch).toBe(1);
        // Envio SEM hiring depois da contrataÃ§Ã£o nÃ£o volta a marcar teste.
        await applyAccessAndRegisterHiring(prisma, T2, "active", undefined);
        expect(
          (
            await prisma.tenantLearningState.findUniqueOrThrow({
              where: { tenantId: T2 },
            })
          ).observedWithoutHiringAt?.toISOString(),
        ).toBe("2026-12-02T10:00:00.000Z");
      } finally {
        await prisma.learningProgress.deleteMany({ where: { tenantId: T2 } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: T2 },
        });
        await prisma.tenant.delete({ where: { id: T2 } });
      }
    });

    it("escritÃ³rio que nunca foi visto em teste e jÃ¡ chega contratado: sÃ³ registra", async () => {
      const T3 = `${T}-direto`;
      await prisma.tenant.create({ data: { id: T3, slug: T3, name: T3 } });
      try {
        await markUnderstood(T3, userId, "acoes.quadro", 1);
        const r = await applyAccessAndRegisterHiring(
          prisma,
          T3,
          "active",
          hire("assinatura-direta-01", "2026-12-02T15:00:00.000Z"),
        );
        expect(r).toEqual({ learningReset: false, outcome: "RECORDED" });
        expect((await getLearning(T3, userId)).understood).toHaveLength(1);
      } finally {
        await prisma.learningProgress.deleteMany({ where: { tenantId: T3 } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: T3 },
        });
        await prisma.tenant.delete({ where: { id: T3 } });
      }
    });

    it("confirmaÃ§Ã£o ANTERIOR ao Ãºltimo envio sem hiring nÃ£o reinicia (assinatura antiga recÃ©m-vista)", async () => {
      const T4 = `${T}-antiga`;
      await prisma.tenant.create({ data: { id: T4, slug: T4, name: T4 } });
      try {
        await markUnderstood(T4, userId, "acoes.quadro", 1);
        await noteAccessWithoutHiring(
          prisma,
          T4,
          new Date("2026-12-03T09:00:00.000Z"),
        );
        const r = await applyAccessAndRegisterHiring(
          prisma,
          T4,
          "active",
          hire("assinatura-antiga-01", "2026-06-10T12:00:00.000Z"),
        );
        expect(r).toEqual({ learningReset: false, outcome: "RECORDED" });
        expect((await getLearning(T4, userId)).epoch).toBe(0);
        expect((await getLearning(T4, userId)).understood).toHaveLength(1);
      } finally {
        await prisma.learningProgress.deleteMany({ where: { tenantId: T4 } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: T4 },
        });
        await prisma.tenant.delete({ where: { id: T4 } });
      }
    });
  },
);
