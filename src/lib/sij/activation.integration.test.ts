/**
 * Fluxo comercial do SIJ contra PostgreSQL REAL (TEST_DATABASE_URL `_test`/`_ci`;
 * sem a variável a suíte é pulada). Dados sintéticos; LeadForge e SIJ
 * simulados no `fetch` (nenhuma chamada real, nenhum consumo pago).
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
import {
  closeActivation,
  confirmActivation,
  confirmRetro,
  reconcileVendorDeactivations,
  registerActivation,
  listTenantActivations,
  requestSijActivation,
  retryDueActivationTickets,
  withPlatformCommand,
} from "./activation";
import { completeMonitoringOnboarding } from "./onboarding";
import { addMonitoredOab } from "./monitored-oab";
import { runNextSijRetro } from "./retro";

const suffix = randomUUID().slice(0, 8);
const ACCOUNT = `act-${suffix}`;
const T = {
  basic: `act-b-${suffix}`,
  addon: `act-a-${suffix}`,
  plus: `act-p-${suffix}`,
  other: `act-o-${suffix}`,
  cancel: `act-c-${suffix}`,
};
const base = (parseInt(suffix.slice(0, 5), 16) % 700000) + 200000;
const NOW = new Date("2026-11-20T12:00:00Z");

/* LeadForge e SIJ simulados. */
const lf = { calls: [] as Array<Record<string, unknown>>, down: false };
const sij = { pages: [] as unknown[][], calls: 0 };
vi.stubGlobal(
  "fetch",
  vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "leadforge.test") {
      if (lf.down) throw new Error("rede");
      const body = JSON.parse(String(init?.body ?? "{}"));
      lf.calls.push(body);
      const id = `T-${lf.calls.filter((c) => c.idempotencyKey === body.idempotencyKey).length === 1 ? lf.calls.length : "dup"}`;
      return new Response(JSON.stringify({ created: true, request: { id } }), {
        status: 200,
      });
    }
    sij.calls++;
    const page = Number(url.searchParams.get("page") ?? "1");
    const from = url.searchParams.get("dateFrom")!;
    const cases = page === 1 ? (sij.pages.shift() ?? []) : [];
    return new Response(
      JSON.stringify({
        pagination: {
          page,
          pageSize: 500,
          total: cases.length,
          hasMore: false,
        },
        cases: cases.map((c) => ({
          ...(c as object),
          dataDisponibilizacao: from,
        })),
      }),
      { status: 200 },
    );
  }),
);

function item(id: string, oabs: string[], cnj = "00001230020268210001") {
  return {
    id: `${suffix}-${id}`,
    numeroProcesso: cnj,
    nomeClasse: "PROCEDIMENTO COMUM",
    siglaTribunal: "TJRS",
    texto: `Texto sintético ${id}.`,
    tipoComunicacao: "Intimação",
    advogados: oabs.map((n) => ({
      nome: "Pessoa sintética",
      inscricoesOab: { principal: { ufOab: "RS", numeroOab: n } },
    })),
  };
}

let actor = 0;
const oab = (i: number) => String(base + i);

describe.skipIf(!isLocalDb)(
  "SIJ — contratação, ativação e retroativo (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    beforeAll(async () => {
      vi.stubEnv("LEADFORGE_BRIDGE_URL", "https://leadforge.test");
      vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "segredo-sintetico");
      vi.stubEnv("SIJ_ACCOUNT_KEY", ACCOUNT);
      const plans = {
        [T.basic]: { modules: ["essencial", "processos"] },
        [T.addon]: { modules: ["essencial", "processos", "sij"] },
        [T.plus]: {
          modules: ["essencial", "processos", "documentos", "sij"],
          limits: { sijOabs: 2, djenOabs: 3 },
        },
        [T.other]: { modules: ["essencial", "processos", "sij"] },
        [T.cancel]: { modules: ["essencial", "processos", "sij"] },
      };
      for (const [id, entitlements] of Object.entries(plans)) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}`, entitlements },
        });
      }
      actor = (
        await prisma.user.create({
          data: {
            name: "Admin sintético",
            email: `admin-act-${suffix}@exemplo.test`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
          },
        })
      ).id;
    });

    afterAll(async () => {
      vi.unstubAllEnvs();
      await prisma.sijInboxItem.deleteMany({ where: { accountKey: ACCOUNT } });
      await prisma.sijIngestRun.deleteMany({ where: { accountKey: ACCOUNT } });
      await prisma.platformCommand.deleteMany({
        where: { key: { startsWith: `cmd-${suffix}` } },
      });
      for (const id of Object.values(T)) {
        await prisma.entityReminder
          .deleteMany({ where: { tenantId: id } })
          .catch(() => undefined);
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.integrationSyncRun.deleteMany({ where: { tenantId: id } });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.setting.deleteMany({ where: { tenantId: id } });
        // A5.1B: a ingestão garante o departamento principal (fallback da
        // OAB), com auditoria da criação.
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId: actor } });
      await prisma.user.delete({ where: { id: actor } });
      await prisma.$disconnect();
    });

    it("Basic sem SIJ: OAB e DJEN gravados, oferta do módulo, nenhum chamado", async () => {
      const out = await completeMonitoringOnboarding(T.basic, actor, {
        professionalName: "Dra. Sintética",
        oabs: [{ uf: "RS", number: oab(1) }],
        retro: true,
      });
      expect(out.activations).toEqual([]);
      expect(out.offers.map((o) => o.code)).toEqual(["SIJ_NOT_IN_PLAN"]);
      const row = await prisma.monitoredOab.findFirstOrThrow({
        where: { tenantId: T.basic },
      });
      expect(row).toMatchObject({
        djenEnabled: true,
        sijStatus: "NONE",
        label: "Dra. Sintética",
      });
      expect(lf.calls).toHaveLength(0);
    });

    it("Basic com adicional: pede, abre um chamado; pedido/pagamento repetido não duplica", async () => {
      const first = await completeMonitoringOnboarding(T.addon, actor, {
        oabs: [{ uf: "RS", number: oab(2) }],
        retro: true,
      });
      const again = await completeMonitoringOnboarding(T.addon, actor, {
        oabs: [{ uf: "RS", number: oab(2) }],
        retro: true,
      });
      expect(first.activations).toHaveLength(1);
      expect(again.activations[0]!.id).toBe(first.activations[0]!.id);
      // Concorrência: dois cliques ao mesmo tempo.
      const [a, b] = await Promise.all([
        requestSijActivation({
          tenantId: T.addon,
          monitoredOabId: first.oabIds[0]!,
          actorId: actor,
        }),
        requestSijActivation({
          tenantId: T.addon,
          monitoredOabId: first.oabIds[0]!,
          actorId: actor,
        }),
      ]);
      expect(a.id).toBe(b.id);
      expect(
        await prisma.sijActivationRequest.count({
          where: { tenantId: T.addon },
        }),
      ).toBe(1);
      expect(lf.calls).toHaveLength(1);
      expect(first.activations[0]).toMatchObject({
        status: "OPEN",
        ticketStatus: "OPEN",
        retro: { kind: "FREE", status: "WAITING_ACTIVATION", months: 3 },
      });
      const oabRow = await prisma.monitoredOab.findUniqueOrThrow({
        where: { id: first.oabIds[0]! },
      });
      expect(oabRow.sijStatus).toBe("REQUESTED");
    });

    it("OAB adicional: além da cota do plano, 409 com oferta; Plus com 2 vagas aceita a segunda", async () => {
      const second = await addMonitoredOab({
        tenantId: T.addon,
        uf: "RS",
        number: oab(3),
        actorId: actor,
      });
      await expect(
        requestSijActivation({
          tenantId: T.addon,
          monitoredOabId: second.id,
          actorId: actor,
        }),
      ).rejects.toMatchObject({ status: 409, code: "SIJ_OAB_LIMIT" });

      const plus = await completeMonitoringOnboarding(T.plus, actor, {
        oabs: [
          { uf: "RS", number: oab(4) },
          { uf: "RS", number: oab(5) },
          { uf: "RS", number: oab(6) },
        ],
        retro: true,
      });
      expect(plus.activations).toHaveLength(2);
      expect(plus.offers.map((o) => o.code)).toContain("SIJ_OAB_LIMIT");
      // Retroativo gratuito só na primeira OAB do escritório.
      expect(plus.activations.map((a) => a.retro?.kind)).toEqual([
        "FREE",
        "PAID",
      ]);
      expect(plus.activations[1]!.retro?.status).toBe("AWAITING_PAYMENT");
    });

    it("ponte fora do ar: pedido gravado, chamado pendente e reenviado depois, uma vez só", async () => {
      lf.down = true;
      const row = await addMonitoredOab({
        tenantId: T.other,
        uf: "RS",
        number: oab(7),
        actorId: actor,
      });
      const pending = await requestSijActivation({
        tenantId: T.other,
        monitoredOabId: row.id,
        actorId: actor,
      });
      expect(pending.ticketStatus).toBe("PENDING");
      lf.down = false;
      const before = lf.calls.length;
      const later = new Date(Date.now() + 10 * 60_000);
      expect(await retryDueActivationTickets({ now: later })).toEqual({
        sent: 1,
        pending: 0,
      });
      expect(await retryDueActivationTickets({ now: later })).toEqual({
        sent: 0,
        pending: 0,
      });
      expect(lf.calls.length - before).toBe(1);
    });

    it("confirmação administrativa: só ela ativa; repetir é seguro; retroativo gratuito entra na fila", async () => {
      const [req] = await listTenantActivations(T.addon);
      const oabRow = await prisma.monitoredOab.findUniqueOrThrow({
        where: { id: req!.monitoredOabId },
      });
      expect(oabRow.sijStatus).not.toBe("ACTIVE");
      const out = await confirmActivation(req!.id, {
        actor: "ops",
        accountKey: ACCOUNT,
      });
      expect(out).toMatchObject({ status: "ACTIVATED", activatedNow: true });
      expect(
        (
          await confirmActivation(req!.id, {
            actor: "ops",
            accountKey: ACCOUNT,
          })
        ).activatedNow,
      ).toBe(false);
      expect(
        (
          await prisma.monitoredOab.findUniqueOrThrow({
            where: { id: oabRow.id },
          })
        ).sijStatus,
      ).toBe("ACTIVE");
      expect(
        (
          await prisma.sijRetroUsage.findUniqueOrThrow({
            where: { activationRequestId: req!.id },
          })
        ).status,
      ).toBe("QUEUED");
    });

    it("retroativo: fatias paginadas, checkpoint, sem aviso em massa e só para quem pediu", async () => {
      // OAB do outro escritório ativa na mesma conta: não pode receber o histórico.
      const [otherReq] = await listTenantActivations(T.other);
      await confirmActivation(otherReq!.id, {
        actor: "ops",
        accountKey: ACCOUNT,
      });
      const [req] = await listTenantActivations(T.addon);
      const own = (
        await prisma.monitoredOab.findUniqueOrThrow({
          where: { id: req!.monitoredOabId },
        })
      ).number;
      const client = await prisma.client.create({
        data: { type: "PF", name: "Cliente sintético", tenantId: T.addon },
      });
      await prisma.process.create({
        data: {
          clientId: client.id,
          tenantId: T.addon,
          area: "civel",
          processNumber: "00001230020268210001",
        } as never,
      });
      sij.calls = 0;
      sij.pages = [
        [item("r1", [own]), item("r2", [own, oab(7)])],
        [item("r3", [oab(7)])],
        [],
        [item("r1", [own])],
      ];
      const account = {
        key: ACCOUNT,
        config: { token: "t", baseUrl: "https://sij.exemplo.test" },
      };
      const out = await runNextSijRetro({ account, now: NOW, retryBaseMs: 0 });
      expect(out.status).toBe("DONE");
      expect(out.summary).toMatchObject({ slicesDone: 4, created: 2 });
      expect(sij.calls).toBe(4);
      expect(
        await prisma.courtPublication.count({ where: { tenantId: T.addon } }),
      ).toBe(2);
      expect(
        await prisma.courtPublication.count({ where: { tenantId: T.other } }),
      ).toBe(0);
      expect(
        await prisma.entityReminder.count({ where: { tenantId: T.addon } }),
      ).toBe(0);
      expect(await runNextSijRetro({ account, now: NOW })).toMatchObject({
        status: "IDLE",
      });
    });

    it("retroativo adicional: pagamento confirmado uma vez; repetir não cria outro uso", async () => {
      const reqs = await listTenantActivations(T.plus);
      const paid = reqs.find((r) => r.retro?.kind === "PAID")!;
      expect(
        (await confirmRetro(paid.id, { actor: "ops", paymentRef: "MP-1" }))
          .retroStatus,
      ).toBe("WAITING_ACTIVATION");
      expect(
        (await confirmRetro(paid.id, { actor: "ops", paymentRef: "MP-1" }))
          .retroStatus,
      ).toBe("WAITING_ACTIVATION");
      expect(
        await prisma.sijRetroUsage.count({
          where: { activationRequestId: paid.id },
        }),
      ).toBe(1);
    });

    it("cancelar, falha do fornecedor e suspensão", async () => {
      const reqs = await listTenantActivations(T.plus);
      const [x, y] = reqs;
      expect(
        await closeActivation(x!.id, { action: "cancel", actor: "ops" }),
      ).toMatchObject({
        status: "CANCELLED",
        oabStatus: "NONE",
      });
      expect(
        await closeActivation(y!.id, {
          action: "failure",
          actor: "ops",
          code: "VENDOR_REJECTED",
        }),
      ).toMatchObject({ status: "FAILED", oabStatus: "NONE" });
      // Depois da falha, pode pedir de novo (novo pedido, não o antigo).
      const retry = await requestSijActivation({
        tenantId: T.plus,
        monitoredOabId: y!.monitoredOabId,
        actorId: actor,
      });
      expect(retry.id).not.toBe(y!.id);
      const [active] = await listTenantActivations(T.addon);
      expect(
        await closeActivation(active!.id, { action: "suspend", actor: "ops" }),
      ).toMatchObject({
        oabStatus: "SUSPENDED",
      });
    });

    it("cadastro no fornecedor, ativação e cancelamento da assinatura geram UM pedido de desativação", async () => {
      const row = await addMonitoredOab({
        tenantId: T.cancel,
        uf: "RS",
        number: oab(9),
        actorId: actor,
      });
      const req = await requestSijActivation({
        tenantId: T.cancel,
        monitoredOabId: row.id,
        actorId: actor,
      });
      expect(req.ticketStatus).toBe("OPEN");
      expect(
        await registerActivation(req.id, { actor: "ops", accountKey: ACCOUNT }),
      ).toMatchObject({ oabStatus: "REGISTERED" });
      // Repetir o cadastro é seguro.
      await registerActivation(req.id, { actor: "ops", accountKey: ACCOUNT });
      await confirmActivation(req.id, { actor: "ops", accountKey: ACCOUNT });
      // Pendência de pagamento não pede desativação.
      await prisma.tenant.update({
        where: { id: T.cancel },
        data: { accessBlock: "awaiting_payment" },
      });
      await reconcileVendorDeactivations();
      expect(
        await prisma.sijActivationRequest.count({
          where: { tenantId: T.cancel, operation: "DEACTIVATE" },
        }),
      ).toBe(0);
      // Assinatura cancelada: um pedido, mesmo reconciliando duas vezes.
      await prisma.tenant.update({
        where: { id: T.cancel },
        data: { accessBlock: null, status: "CANCELED" },
      });
      await reconcileVendorDeactivations();
      await reconcileVendorDeactivations();
      const deactivations = await prisma.sijActivationRequest.findMany({
        where: { tenantId: T.cancel, operation: "DEACTIVATE" },
      });
      expect(deactivations).toHaveLength(1);
      expect(deactivations[0]).toMatchObject({
        reason: "SUBSCRIPTION_CANCELED",
        status: "OPEN",
      });
      // Só a equipe desliga: até a confirmação a OAB segue como estava.
      expect(
        (await prisma.monitoredOab.findUniqueOrThrow({ where: { id: row.id } }))
          .sijStatus,
      ).toBe("ACTIVE");
      expect(
        await confirmActivation(deactivations[0]!.id, { actor: "ops" }),
      ).toMatchObject({ status: "DONE" });
      expect(
        (await prisma.monitoredOab.findUniqueOrThrow({ where: { id: row.id } }))
          .sijStatus,
      ).toBe("SUSPENDED");
      await reconcileVendorDeactivations();
      expect(
        await prisma.sijActivationRequest.count({
          where: { tenantId: T.cancel, operation: "DEACTIVATE" },
        }),
      ).toBe(1);
    });

    it("isolamento: um escritório não pede nem vê a OAB do outro", async () => {
      const [req] = await listTenantActivations(T.addon);
      await expect(
        requestSijActivation({
          tenantId: T.other,
          monitoredOabId: req!.monitoredOabId,
          actorId: actor,
        }),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        (await listTenantActivations(T.other)).some((r) => r.id === req!.id),
      ).toBe(false);
    });

    it("comando da ponte: mesma chave, mesma resposta, uma execução", async () => {
      let runs = 0;
      const run = async () => {
        runs++;
        return { status: 200, body: { ok: true, n: runs } };
      };
      const a = await withPlatformCommand(`cmd-${suffix}-1`, "s", run);
      const b = await withPlatformCommand(`cmd-${suffix}-1`, "s", run);
      expect(b).toMatchObject({ replay: true, body: a.body });
      expect(runs).toBe(1);
      expect(
        (await withPlatformCommand(`cmd-${suffix}-1`, "outro", run)).status,
      ).toBe(409);
    });
  },
);
