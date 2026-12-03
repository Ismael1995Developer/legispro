/**
 * Guia Inteligente contra PostgreSQL REAL (TEST_DATABASE_URL, banco
 * descartável; sem a variável a suíte é pulada).
 *
 * Cobre: persistência por escritório + pessoa + identificador + versão,
 * isolamento entre escritórios e entre pessoas, Entendi idempotente,
 * orientação desconhecida recusada, ativar/desativar, reinício da própria
 * pessoa, reinício do escritório por contratação confirmada e as situações que
 * NÃO reiniciam (renovação, pagamento duplicado, falha de pagamento,
 * reprocessamento), inclusive sob concorrência.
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
  "Guia Inteligente — aprendizado (PostgreSQL)",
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

    it("padrão: orientações ligadas, nada entendido, ciclo 0", async () => {
      expect(await getLearning(A, u.ana)).toEqual({
        enabled: true,
        epoch: 0,
        understood: [],
      });
    });

    it("persiste o Entendi por escritório, pessoa, identificador e versão", async () => {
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

    it("Entendi é idempotente: repetir não duplica nem muda o momento", async () => {
      const before = await prisma.learningProgress.findFirstOrThrow({
        where: { tenantId: A, userId: u.ana, guideKey: KEY },
      });
      // Duplo clique: chamadas simultâneas não falham nem duplicam.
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

    it("duplo clique no primeiro Entendi: simultâneo, sem erro e uma linha só", async () => {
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

    it("isolamento: outra pessoa e outro escritório não veem esse progresso", async () => {
      expect((await getLearning(A, u.beto)).understood).toEqual([]);
      // Mesma pessoa, outro escritório: progresso próprio.
      expect((await getLearning(B, u.multi)).understood).toEqual([]);
      await markUnderstood(B, u.multi, OTHER, 1);
      expect((await getLearning(B, u.multi)).understood).toEqual([
        guideId(OTHER, 1),
      ]);
      expect((await getLearning(A, u.multi)).understood).toEqual([]);
      // A gravação em B não vazou para A.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, guideKey: OTHER },
        }),
      ).toBe(0);
    });

    it("recusa orientação que não existe no catálogo (chave ou versão)", async () => {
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

    it("ativar e desativar é por pessoa e escritório", async () => {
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

    it("reiniciar a própria pessoa apaga só o progresso dela e religa as orientações", async () => {
      await markUnderstood(A, u.beto, KEY, 1);
      await setEnabled(A, u.ana, false);
      const result = await resetUserLearning(A, u.ana);
      expect(result.cleared).toBeGreaterThanOrEqual(1);
      expect(await getLearning(A, u.ana)).toMatchObject({
        enabled: true,
        understood: [],
      });
      // Beto não foi tocado; nem o progresso de Multi em B.
      expect((await getLearning(A, u.beto)).understood).toEqual([
        guideId(KEY, 1),
      ]);
      expect((await getLearning(B, u.multi)).understood).toEqual([
        guideId(OTHER, 1),
      ]);
      // Reiniciar de novo não muda nada.
      expect((await resetUserLearning(A, u.ana)).cleared).toBe(0);
    });

    it("reinício do escritório: todos voltam ao começo, a preferência fica, nada é apagado", async () => {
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
        enabled: false, // quem desligou continua sem as orientações
      });
      // O escritório B não foi reiniciado.
      expect(await getLearning(B, u.multi)).toMatchObject({
        epoch: 0,
        understood: [guideId(OTHER, 1)],
      });
      // O registro antigo continua gravado (auditável), só deixou de valer.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, userId: u.ana, epoch: 0 },
        }),
      ).toBe(1);
    });

    it("depois do reinício, o Entendi vale de novo no ciclo novo", async () => {
      await markUnderstood(A, u.ana, KEY, 1);
      expect((await getLearning(A, u.ana)).understood).toEqual([
        guideId(KEY, 1),
      ]);
      expect(
        await prisma.learningProgress.findFirstOrThrow({
          where: { tenantId: A, userId: u.ana, guideKey: KEY },
        }),
      ).toMatchObject({ epoch: 1 });
      // Ainda uma linha só para esta chave+versão.
      expect(
        await prisma.learningProgress.count({
          where: { tenantId: A, userId: u.ana, guideKey: KEY },
        }),
      ).toBe(1);
    });
  },
);

describe.skipIf(!isLocalDb)(
  "Guia Inteligente — reinício por contratação confirmada (PostgreSQL)",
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

    // Contratação confirmada: identificador estável + momento da confirmação.
    const hire = (id: string, confirmedAt: string) => ({ id, confirmedAt });
    const C1 = hire("assinatura-0001", "2026-03-01T12:00:00.000Z");
    const C2 = hire("assinatura-0002", "2026-09-01T12:00:00.000Z");
    const C3 = hire("assinatura-0003", "2026-11-01T12:00:00.000Z");
    const send = (access: AccessValue, hiring?: unknown) =>
      applyAccessAndRegisterHiring(prisma, T, access, hiring);
    const last = () =>
      prisma.tenantLearningState.findUnique({ where: { tenantId: T } });

    it("sem 'hiring' nada reinicia, mesmo bloqueado → ativo (regularização de pagamento)", async () => {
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

    it("'hiring' malformado, futuro distante ou com acesso bloqueado é ignorado", async () => {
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

    it("assinatura antiga que recebe 'hiring' pela primeira vez (confirmada ANTES de o LegisPro vê-la em teste): só registra, preserva o aprendizado", async () => {
      expect(await send("active", C1)).toEqual({
        learningReset: false,
        outcome: "RECORDED",
      });
      expect(await last()).toMatchObject({ epoch: 0, lastHiringId: C1.id });
      expect((await getLearning(T, userId)).understood).toHaveLength(1);
    });

    it("renovação, regularização, reenvio e pagamento duplicado (mesmo id): preservam", async () => {
      for (let i = 0; i < 4; i++) {
        expect((await send("active", C1)).outcome).toBe("UNCHANGED");
      }
      // Pagamento em atraso e depois regularizado: o id é o mesmo.
      await send("awaiting_payment", C1);
      expect((await send("active", C1)).learningReset).toBe(false);
      expect(await epoch()).toBe(0);
    });

    it("nova contratação (outro id, confirmação mais recente): reinicia uma vez e mantém a preferência", async () => {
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

    it("evento fora de ordem (contratação antiga chegando depois) é ignorado", async () => {
      expect((await send("active", C1)).outcome).toBe("STALE");
      expect(await epoch()).toBe(1);
      expect((await last())!.lastHiringId).toBe(C2.id);
      // Mesmo instante, id diferente: também não reinicia (não há ordem).
      const twin = hire("assinatura-gemea", C2.confirmedAt);
      expect((await send("active", twin)).outcome).toBe("STALE");
      expect(await epoch()).toBe(1);
    });

    it("chamadas simultâneas da mesma nova contratação reiniciam uma vez só", async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, () => send("active", C3)),
      );
      expect(results.filter((r) => r.learningReset)).toHaveLength(1);
      expect(await epoch()).toBe(2);
    });

    it("escritório anterior ao identificador: o primeiro id só registra", async () => {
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

    it("upgrade: módulo novo reapresenta só as orientações que dependem dele", async () => {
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
      // Módulo sem orientação própria: nada acontece. Repetir é inofensivo.
      expect(await presentGuidesForNewModules(T, ["honorarios"])).toEqual({
        guides: [],
        cleared: 0,
      });
      expect((await presentGuidesForNewModules(T, ["sij"])).cleared).toBe(0);
    });

    it("primeira contratação DEPOIS do teste (confirmada após a primeira vez visto sem hiring): reinicia uma única vez; preferência preservada", async () => {
      const T2 = `${T}-trial`;
      await prisma.tenant.create({ data: { id: T2, slug: T2, name: T2 } });
      try {
        await markUnderstood(T2, userId, "acoes.quadro", 1);
        await setEnabled(T2, userId, false);
        // Teste: a ponte traz o escritório ativo, sem contratação, em 01/12.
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
        // Pagamento confirmado em 02/12 15:00; antes de o `hiring` chegar, ainda
        // vem um envio sem ele (03/12): não pode impedir o reinício.
        await noteAccessWithoutHiring(
          prisma,
          T2,
          new Date("2026-12-03T10:00:00.000Z"),
        );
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
        // Reenvio, renovação e regularização (mesmo id): nada mais reinicia.
        for (let i = 0; i < 3; i++) {
          expect(
            (await applyAccessAndRegisterHiring(prisma, T2, "active", first))
              .outcome,
          ).toBe("UNCHANGED");
        }
        expect((await getLearning(T2, userId)).epoch).toBe(1);
        // Envio SEM hiring depois da contratação não volta a marcar teste.
        await applyAccessAndRegisterHiring(prisma, T2, "active", undefined);
        expect(
          (
            await prisma.tenantLearningState.findUniqueOrThrow({
              where: { tenantId: T2 },
            })
          ).observedWithoutHiringAt?.toISOString(),
        ).toBe("2026-12-01T10:00:00.000Z");
      } finally {
        await prisma.learningProgress.deleteMany({ where: { tenantId: T2 } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: T2 },
        });
        await prisma.tenant.delete({ where: { id: T2 } });
      }
    });

    it("isento que passa a contratar: reinicia uma vez; renovação e regularização não reiniciam", async () => {
      const T5 = `${T}-isento`;
      await prisma.tenant.create({ data: { id: T5, slug: T5, name: T5 } });
      const send = (access: "active" | "awaiting_payment", hiring?: unknown) =>
        applyAccessAndRegisterHiring(prisma, T5, access, hiring);
      try {
        await markUnderstood(T5, userId, "acoes.quadro", 1);
        // Isento por meses: ativo, sem contratação, com vários envios.
        await noteAccessWithoutHiring(
          prisma,
          T5,
          new Date("2026-06-01T10:00:00.000Z"),
        );
        for (let i = 0; i < 3; i++) await send("active");
        // Fim da isenção, aguardando pagamento: nada muda no aprendizado.
        await send("awaiting_payment");
        expect((await getLearning(T5, userId)).epoch).toBe(0);
        // Contratou e pagou: reinicia uma vez, mesmo com envios simultâneos.
        const first = hire("assinatura-isento-01", "2026-11-20T12:00:00.000Z");
        const outcomes = await Promise.all([
          send("active", first),
          send("active", first),
          send("active", first),
        ]);
        expect(outcomes.filter((o) => o.learningReset)).toHaveLength(1);
        expect((await getLearning(T5, userId)).epoch).toBe(1);
        // Renovação (mesmo id), atraso e regularização: não reinicia.
        await send("active", first);
        await send("awaiting_payment");
        await send("active", first);
        // Volta a ser isento (sem hiring): também não.
        await send("active");
        expect((await getLearning(T5, userId)).epoch).toBe(1);
        // Já foi cliente, virou isento e contratou DE NOVO: uma vez.
        const second = hire("assinatura-isento-02", "2026-12-01T12:00:00.000Z");
        await send("active", second);
        await send("active", second);
        expect((await getLearning(T5, userId)).epoch).toBe(2);
      } finally {
        await prisma.learningProgress.deleteMany({ where: { tenantId: T5 } });
        await prisma.tenantLearningState.deleteMany({
          where: { tenantId: T5 },
        });
        await prisma.tenant.delete({ where: { id: T5 } });
      }
    });

    it("escritório que nunca foi visto em teste e já chega contratado: só registra", async () => {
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

    it("confirmação ANTERIOR à primeira vez visto sem hiring não reinicia (assinatura antiga recém-vista)", async () => {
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
