/**
 * Bloco A1/A2 (docs/monitoramento-juridico/TESTING.md) — ingestão central do
 * SIJ e OAB monitorada contra PostgreSQL REAL (TEST_DATABASE_URL `_test`/`_ci`;
 * sem a variável a suíte é pulada). Dados 100% sintéticos; o SIJ é simulado no
 * `fetch` (o cliente real roda: paginação, retentativa e contagem de chamadas).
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
vi.mock("@/lib/jwt-secret", () => ({
  getJwtSecret: () => "segredo-de-teste-da-ingestao-central",
}));

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { SYNC_PAUSED_SETTING } from "@/lib/publicacoes/rules";
import { syncSijPublications } from "@/lib/publicacoes/sync";
import {
  redistributeSijForTenant,
  runCentralSijSync,
  type SijAccount,
} from "./central-sync";
import {
  addMonitoredOab,
  applyPlatformOabAction,
  backfillMonitoredOabs,
  listMonitoredOabs,
  requestSijMonitoring,
} from "./monitored-oab";

const suffix = randomUUID().slice(0, 8);
const ACCOUNT = `test-${suffix}`;
const account: SijAccount = {
  key: ACCOUNT,
  config: { token: "token-sintetico", baseUrl: "https://sij.exemplo.test" },
};
const NOW = new Date("2026-11-20T12:00:00Z");
const PLUS = { modules: ["essencial", "processos", "documentos", "sij"] };
const BASIC = { modules: ["essencial", "processos", "documentos"] };
const BASIC_ADDON = { modules: ["essencial", "processos", "sij"] };

// OABs sintéticas: números derivados do sufixo, UF fixa.
const base = (parseInt(suffix.slice(0, 5), 16) % 800000) + 100000;
const OAB = {
  one: String(base),
  two: String(base + 1),
  three: String(base + 2),
  susp: String(base + 3),
  block: String(base + 4),
  paused: String(base + 5),
  down: String(base + 6),
  shared: String(base + 7),
  late: String(base + 8),
  stranger: String(base + 9),
  basic: String(base + 10),
};

const T = {
  one: `mj-1-${suffix}`,
  two: `mj-2-${suffix}`,
  three: `mj-3-${suffix}`,
  basic: `mj-b-${suffix}`,
  susp: `mj-s-${suffix}`,
  block: `mj-k-${suffix}`,
  paused: `mj-p-${suffix}`,
  down: `mj-d-${suffix}`,
  fill: `mj-f-${suffix}`,
};

/* ------------------------------ SIJ simulado ------------------------------ */

type PageSpec = { cases: unknown[]; hasMore: boolean } | { status: number };
const sij = {
  pages: [] as PageSpec[],
  calls: 0,
  delayMs: 0,
};

function sijPages(...pages: PageSpec[]) {
  sij.pages = pages;
  sij.calls = 0;
}

vi.stubGlobal(
  "fetch",
  vi.fn(async (input: string) => {
    sij.calls++;
    if (sij.delayMs) await new Promise((r) => setTimeout(r, sij.delayMs));
    const url = new URL(input);
    const page = Number(url.searchParams.get("page") ?? "1");
    const spec = sij.pages[page - 1] ?? { cases: [], hasMore: false };
    if ("status" in spec) {
      return new Response("indisponível", { status: spec.status });
    }
    return new Response(
      JSON.stringify({
        officeName: "Conta sintética",
        pagination: {
          page,
          pageSize: 500,
          total: spec.cases.length,
          hasMore: spec.hasMore,
        },
        cases: spec.cases,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }),
);

let seq = 0;
function item(
  oabs: string[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  seq++;
  return {
    id: `${suffix}-item-${seq}`,
    numeroProcesso: `0000${String(seq).padStart(3, "0")}0020268210001`,
    dataDisponibilizacao: "2026-11-18",
    nomeClasse: "PROCEDIMENTO COMUM",
    nomeOrgao: "Vara sintética",
    siglaTribunal: "TJRS",
    texto: `Texto sintético ${seq}.`,
    tipoComunicacao: "Intimação",
    tipoDocumento: "Despacho",
    link: null,
    visualizado: false,
    advogados: oabs.map((num) => ({
      nome: "Pessoa sintética",
      inscricoesOab: {
        principal: { ufOab: "RS", numeroOab: num },
        suplementares: [],
      },
    })),
    ...extra,
  };
}

/* --------------------------------- apoio ---------------------------------- */

let actorId = 0;
const oabIds = new Map<string, number>();

async function activate(
  tenantId: string,
  number: string,
  opts: { allowShared?: boolean } = {},
) {
  const created = await addMonitoredOab({
    tenantId,
    uf: "RS",
    number,
    actorId,
  });
  oabIds.set(`${tenantId}:${number}`, created.id);
  await applyPlatformOabAction(created.id, {
    action: "register",
    actor: "plataforma-teste",
    accountKey: ACCOUNT,
  });
  return applyPlatformOabAction(created.id, {
    action: "activate",
    actor: "plataforma-teste",
    accountKey: ACCOUNT,
    confirmVendorActive: true,
    allowShared: opts.allowShared,
  });
}

const pubs = (tenantId: string) =>
  prisma.courtPublication.findMany({
    where: { tenantId },
    select: { externalId: true, text: true, link: true },
    orderBy: { externalId: "asc" },
  });

const inbox = (externalId: string) =>
  prisma.sijInboxItem.findUniqueOrThrow({
    where: { accountKey_externalId: { accountKey: ACCOUNT, externalId } },
  });

async function resetIngest() {
  await prisma.sijInboxItem.deleteMany({ where: { accountKey: ACCOUNT } });
  await prisma.sijIngestRun.deleteMany({ where: { accountKey: ACCOUNT } });
  await prisma.sijIngestCheckpoint.deleteMany({
    where: { accountKey: ACCOUNT },
  });
  const ids = Object.values(T);
  await prisma.publicationSuggestion.deleteMany({
    where: { tenantId: { in: ids } },
  });
  await prisma.processValue.deleteMany({ where: { tenantId: { in: ids } } });
  await prisma.courtPublication.deleteMany({
    where: { tenantId: { in: ids } },
  });
  await prisma.integrationSyncRun.deleteMany({
    where: { tenantId: { in: ids } },
  });
}

const run = (extra: Partial<Parameters<typeof runCentralSijSync>[0]> = {}) =>
  runCentralSijSync({
    trigger: "CRON",
    account,
    now: NOW,
    retryBaseMs: 0,
    ...extra,
  });

describe.skipIf(!isLocalDb)(
  "SIJ — ingestão central e OAB monitorada (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    beforeAll(async () => {
      const plans: Record<string, unknown> = {
        [T.one]: PLUS,
        [T.two]: BASIC_ADDON,
        [T.three]: PLUS,
        [T.basic]: BASIC,
        [T.susp]: PLUS,
        [T.block]: PLUS,
        [T.paused]: PLUS,
        [T.down]: PLUS,
        [T.fill]: PLUS,
      };
      for (const [id, entitlements] of Object.entries(plans)) {
        await prisma.tenant.create({
          data: {
            id,
            slug: id,
            name: `Escritório ${id}`,
            entitlements,
          } as never,
        });
      }
      actorId = (
        await prisma.user.create({
          data: {
            name: "Admin sintético",
            email: `admin-mj-${suffix}@exemplo.test`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: {
                tenantId: T.one,
                role: "admin",
                active: true,
                rbacStatus: "ACTIVE",
                legacyRole: "ADMIN",
              },
            },
          },
        })
      ).id;

      await activate(T.one, OAB.one);
      await activate(T.two, OAB.two);
      await activate(T.three, OAB.three);
      await activate(T.susp, OAB.susp);
      await activate(T.block, OAB.block);
      await activate(T.paused, OAB.paused);
      await activate(T.down, OAB.down);
      // Depois de ativadas, o escritório deixa de ser elegível.
      await prisma.tenant.update({
        where: { id: T.susp },
        data: { status: "SUSPENDED" },
      });
      await prisma.tenant.update({
        where: { id: T.block },
        data: { accessBlock: "awaiting_payment" },
      });
      await prisma.setting.create({
        data: { tenantId: T.paused, key: SYNC_PAUSED_SETTING, value: "true" },
      });
      await prisma.tenant.update({
        where: { id: T.down },
        data: { entitlements: BASIC } as never,
      });
    });

    afterAll(async () => {
      await resetIngest();
      await prisma.sijIngestRun.deleteMany({
        where: { accountKey: `vazia-${suffix}` },
      });
      for (const id of Object.values(T)) {
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.setting.deleteMany({ where: { tenantId: id } });
        await prisma.monitoredOab.deleteMany({ where: { tenantId: id } });
        await prisma.lawyer.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
        // A5.1B: a ingestão garante o departamento principal (fallback da
        // OAB), com auditoria da criação.
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId } });
      await prisma.user.deleteMany({
        where: { email: { endsWith: `-mj-${suffix}@exemplo.test` } },
      });
      await prisma.$disconnect();
    });

    it("uma leitura por ciclo distribui cada comunicação só a quem tem a OAB ativa", async () => {
      await resetIngest();
      const a = item([OAB.one]);
      const b = item([OAB.two]);
      const c = item([OAB.three]);
      const both = item([OAB.one, OAB.two]);
      const noOab = item([]);
      const stranger = item([OAB.stranger]);
      sijPages({ cases: [a, b, c, both, noOab, stranger], hasMore: false });

      const result = await run();

      // Antes (MJ-001) seriam 3 leituras, uma por escritório.
      expect(sij.calls).toBe(1);
      expect(result).toMatchObject({ status: "OK", checkpointAdvanced: true });
      expect(result.metrics).toMatchObject({
        apiCalls: 1,
        pages: 1,
        itemsReceived: 6,
        itemsNew: 6,
        itemsDelivered: 4,
        itemsUnassigned: 2,
        tenantsDelivered: 3,
      });
      expect((await pubs(T.one)).map((p) => p.externalId)).toEqual(
        [a.id, both.id].sort(),
      );
      expect((await pubs(T.two)).map((p) => p.externalId)).toEqual(
        [b.id, both.id].sort(),
      );
      expect((await pubs(T.three)).map((p) => p.externalId)).toEqual([c.id]);
      expect(await inbox(noOab.id as string)).toMatchObject({
        status: "UNASSIGNED",
        statusReason: "NO_OAB",
      });
      expect(await inbox(stranger.id as string)).toMatchObject({
        status: "UNASSIGNED",
        statusReason: "NO_ACTIVE_OAB",
      });
      // Resumo por escritório no histórico que o painel já lê.
      const summary = await prisma.integrationSyncRun.findFirstOrThrow({
        where: { tenantId: T.one },
      });
      expect(summary).toMatchObject({
        status: "OK",
        trigger: "CRON",
        created: 2,
      });

      // Repetir a mesma janela não duplica nada.
      sijPages({ cases: [a, b, c, both, noOab, stranger, a], hasMore: false });
      const again = await run();
      expect(again.metrics.itemsNew).toBe(0);
      expect(await pubs(T.one)).toHaveLength(2);
      expect(await pubs(T.two)).toHaveLength(2);
      expect(
        await prisma.sijInboxItem.count({ where: { accountKey: ACCOUNT } }),
      ).toBe(6);
    });

    it("linha de base (MJ-001): o caminho antigo, por escritório, lê a mesma janela 3 vezes", async () => {
      await resetIngest();
      sijPages({
        cases: [item([OAB.one]), item([OAB.two]), item([OAB.three])],
        hasMore: false,
      });
      for (const [tenantId, number] of [
        [T.one, OAB.one],
        [T.two, OAB.two],
        [T.three, OAB.three],
      ] as const) {
        await syncSijPublications({
          tenantId,
          trigger: "CRON",
          config: account.config,
          oabs: new Set([`RS:${number}`]),
          now: NOW,
          retryBaseMs: 0,
        });
      }
      expect(sij.calls).toBe(3);
    });

    it("escritório suspenso, bloqueado, pausado ou sem SIJ no plano não recebe", async () => {
      await resetIngest();
      const items = [OAB.susp, OAB.block, OAB.paused, OAB.down].map((n) =>
        item([n]),
      );
      const ok = item([OAB.one]);
      sijPages({ cases: [...items, ok], hasMore: false });
      const result = await run();
      expect(result.status).toBe("OK");
      for (const id of [T.susp, T.block, T.paused, T.down]) {
        expect(await pubs(id)).toHaveLength(0);
      }
      for (const it of items) {
        expect(await inbox(it.id as string)).toMatchObject({
          status: "UNASSIGNED",
          statusReason: "TENANT_NOT_ELIGIBLE",
        });
      }
      expect(await pubs(T.one)).toHaveLength(1);
    });

    it("sem escritório elegível com OAB ativa não há chamada paga; sem token também não", async () => {
      sijPages({ cases: [item([OAB.one])], hasMore: false });
      const empty = await runCentralSijSync({
        trigger: "CRON",
        account: { ...account, key: `vazia-${suffix}` },
        now: NOW,
      });
      expect(empty).toMatchObject({
        status: "SKIPPED",
        skippedReason: "NO_ACTIVE_OAB",
      });
      const none = await runCentralSijSync({
        trigger: "CRON",
        account: null,
        now: NOW,
      });
      expect(none).toMatchObject({
        status: "SKIPPED",
        skippedReason: "NOT_CONFIGURED",
      });
      expect(sij.calls).toBe(0);
    });

    it("pagina até o fim e grava o checkpoint persistente", async () => {
      await resetIngest();
      const p1 = [item([OAB.one]), item([OAB.two])];
      const p2 = [item([OAB.three])];
      const p3 = [item([OAB.one])];
      sijPages(
        { cases: p1, hasMore: true },
        { cases: p2, hasMore: true },
        { cases: p3, hasMore: false },
      );
      const result = await run();
      expect(result.metrics).toMatchObject({
        apiCalls: 3,
        pages: 3,
        itemsReceived: 4,
        itemsDelivered: 4,
      });
      const checkpoint = await prisma.sijIngestCheckpoint.findUniqueOrThrow({
        where: { accountKey: ACCOUNT },
      });
      expect(checkpoint).toMatchObject({
        windowTo: result.windowTo,
        runId: result.runId,
      });
    });

    it("falha no meio: o já lido é entregue, o checkpoint não anda e a próxima execução recupera sem duplicar", async () => {
      await resetIngest();
      const p1 = [item([OAB.one]), item([OAB.two])];
      const p2 = [item([OAB.three])];
      sijPages({ cases: p1, hasMore: true }, { status: 503 });

      const failed = await run();
      // Página 2: 1 tentativa + 3 retentativas, todas contadas.
      expect(failed.metrics.apiCalls).toBe(5);
      expect(failed).toMatchObject({
        status: "FAILED",
        errorCode: "UPSTREAM",
        checkpointAdvanced: false,
      });
      expect(await pubs(T.one)).toHaveLength(1);
      expect(await pubs(T.three)).toHaveLength(0);
      expect(
        await prisma.sijIngestCheckpoint.count({
          where: { accountKey: ACCOUNT },
        }),
      ).toBe(0);

      sijPages({ cases: p1, hasMore: true }, { cases: p2, hasMore: false });
      const recovered = await run();
      expect(recovered).toMatchObject({
        status: "OK",
        checkpointAdvanced: true,
      });
      expect(recovered.windowFrom).toBe(failed.windowFrom);
      expect(await pubs(T.one)).toHaveLength(1);
      expect(await pubs(T.two)).toHaveLength(1);
      expect(await pubs(T.three)).toHaveLength(1);
    });

    it("duas execuções simultâneas: só uma lê o fornecedor", async () => {
      await resetIngest();
      sijPages({ cases: [item([OAB.one])], hasMore: false });
      sij.delayMs = 400;
      try {
        const [r1, r2] = await Promise.all([run(), run()]);
        const statuses = [r1.status, r2.status].sort();
        expect(statuses).toEqual(["OK", "SKIPPED"]);
        expect(
          [r1, r2].find((r) => r.status === "SKIPPED")?.skippedReason,
        ).toBe("RUNNING");
        expect(sij.calls).toBe(1);
        expect(await pubs(T.one)).toHaveLength(1);
      } finally {
        sij.delayMs = 0;
      }
    });

    it("escritório ocupado: o item fica PENDING e entra no ciclo seguinte sem reler a janela antiga", async () => {
      await resetIngest();
      const busy = await prisma.integrationSyncRun.create({
        data: {
          tenantId: T.one,
          provider: "SIJ",
          trigger: "MANUAL",
          status: "RUNNING",
          startedAt: new Date(),
        },
      });
      const forOne = item([OAB.one]);
      const forTwo = item([OAB.two]);
      sijPages({ cases: [forOne, forTwo], hasMore: false });
      const first = await run();
      expect(first.status).toBe("PARTIAL");
      expect(first.checkpointAdvanced).toBe(true);
      expect(first.metrics.itemsPending).toBe(1);
      expect(await inbox(forOne.id as string)).toMatchObject({
        status: "PENDING",
        deliveryAttempts: 1,
      });
      expect(await pubs(T.one)).toHaveLength(0);
      expect(await pubs(T.two)).toHaveLength(1);

      await prisma.integrationSyncRun.delete({ where: { id: busy.id } });
      sijPages({ cases: [], hasMore: false });
      const second = await run();
      expect(second.status).toBe("OK");
      expect(second.metrics.apiCalls).toBe(1);
      expect((await pubs(T.one)).map((p) => p.externalId)).toEqual([forOne.id]);
      expect(await inbox(forOne.id as string)).toMatchObject({
        status: "DELIVERED",
      });
    });

    it("OAB ativa em dois escritórios sem aprovação = CONFLICT; com aprovação explícita entrega aos dois", async () => {
      await resetIngest();
      await activate(T.one, OAB.shared);
      const other = await addMonitoredOab({
        tenantId: T.three,
        uf: "RS",
        number: OAB.shared,
        actorId,
      });
      await applyPlatformOabAction(other.id, {
        action: "register",
        actor: "plataforma-teste",
        accountKey: ACCOUNT,
      });
      await expect(
        applyPlatformOabAction(other.id, {
          action: "activate",
          actor: "plataforma-teste",
          accountKey: ACCOUNT,
          confirmVendorActive: true,
        }),
      ).rejects.toMatchObject({
        status: 409,
        code: "OAB_SHARED_REQUIRES_APPROVAL",
      });

      // Dado antigo/forçado: ACTIVE nos dois sem aprovação.
      await prisma.monitoredOab.update({
        where: { id: other.id },
        data: {
          sijStatus: "ACTIVE",
          sijAccountKey: ACCOUNT,
          sijActivatedAt: NOW,
          sijActivatedBy: "dado-antigo",
        },
      });
      const shared = item([OAB.shared]);
      sijPages({ cases: [shared], hasMore: false });
      await run();
      expect(await inbox(shared.id as string)).toMatchObject({
        status: "CONFLICT",
        statusReason: "OAB_CONFLICT",
      });
      expect(await pubs(T.one)).toHaveLength(0);
      expect(await pubs(T.three)).toHaveLength(0);

      // Regularização pela plataforma, com a regra comercial validada.
      await prisma.monitoredOab.update({
        where: { id: other.id },
        data: { sijStatus: "REGISTERED" },
      });
      await applyPlatformOabAction(other.id, {
        action: "activate",
        actor: "plataforma-teste",
        accountKey: ACCOUNT,
        confirmVendorActive: true,
        allowShared: true,
      });
      sij.calls = 0;
      await redistributeSijForTenant({
        tenantId: T.one,
        accountKey: ACCOUNT,
        now: NOW,
      });
      await redistributeSijForTenant({
        tenantId: T.three,
        accountKey: ACCOUNT,
        now: NOW,
      });
      expect(sij.calls).toBe(0);
      expect(await pubs(T.one)).toHaveLength(1);
      expect(await pubs(T.three)).toHaveLength(1);
      expect((await inbox(shared.id as string)).status).toBe("DELIVERED");
    });

    it("ativação posterior entrega o que já chegou, sem nova chamada ao fornecedor", async () => {
      await resetIngest();
      const late = await addMonitoredOab({
        tenantId: T.two,
        uf: "RS",
        number: OAB.late,
        actorId,
      });
      await applyPlatformOabAction(late.id, {
        action: "register",
        actor: "plataforma-teste",
        accountKey: ACCOUNT,
      });
      const early = item([OAB.late]);
      sijPages({ cases: [early], hasMore: false });
      await run();
      expect(await inbox(early.id as string)).toMatchObject({
        status: "UNASSIGNED",
        statusReason: "NO_ACTIVE_OAB",
      });
      expect(await pubs(T.two)).toHaveLength(0);

      await applyPlatformOabAction(late.id, {
        action: "activate",
        actor: "plataforma-teste",
        accountKey: ACCOUNT,
        confirmVendorActive: true,
      });
      sij.calls = 0;
      const result = await redistributeSijForTenant({
        tenantId: T.two,
        accountKey: ACCOUNT,
        now: NOW,
      });
      expect(sij.calls).toBe(0);
      expect(result.metrics.apiCalls).toBe(0);
      expect(result.status).toBe("OK");
      expect((await pubs(T.two)).map((p) => p.externalId)).toEqual([early.id]);
      expect((await inbox(early.id as string)).status).toBe("DELIVERED");
    });

    it("comunicação sigilosa chega como veio, sem conteúdo inventado; a área de preparação não tem escritório", async () => {
      await resetIngest();
      const secret = item([OAB.one], {
        texto: "Processo sigiloso",
        link: null,
      });
      sijPages({ cases: [secret], hasMore: false });
      await run();
      const [pub] = await pubs(T.one);
      expect(pub).toMatchObject({ text: "Processo sigiloso", link: null });
      const staged = await inbox(secret.id as string);
      expect(Object.keys(staged)).not.toContain("tenantId");
    });

    it("OAB: SIJ só com o módulo; ACTIVE só com confirmação; isolamento entre escritórios", async () => {
      const basic = await addMonitoredOab({
        tenantId: T.basic,
        uf: "rs",
        number: `0${OAB.basic}`,
        actorId,
      });
      expect(basic).toMatchObject({
        uf: "RS",
        number: OAB.basic,
        sijStatus: "NONE",
      });
      await expect(
        requestSijMonitoring({ tenantId: T.basic, id: basic.id, actorId }),
      ).rejects.toMatchObject({ status: 403, code: "SIJ_NOT_IN_PLAN" });
      // Ativação forçada pela plataforma também é recusada sem o módulo.
      await applyPlatformOabAction(basic.id, {
        action: "register",
        actor: "plataforma-teste",
        accountKey: ACCOUNT,
      });
      await expect(
        applyPlatformOabAction(basic.id, {
          action: "activate",
          actor: "plataforma-teste",
          accountKey: ACCOUNT,
          confirmVendorActive: true,
        }),
      ).rejects.toMatchObject({ code: "TENANT_NOT_ENTITLED" });

      const plus = await addMonitoredOab({
        tenantId: T.fill,
        uf: "RS",
        number: OAB.basic,
        actorId,
      });
      const requested = await requestSijMonitoring({
        tenantId: T.fill,
        id: plus.id,
        actorId,
      });
      expect(requested.sijStatus).toBe("REQUESTED");
      // Idempotente.
      expect(
        (await requestSijMonitoring({ tenantId: T.fill, id: plus.id, actorId }))
          .sijStatus,
      ).toBe("REQUESTED");
      await expect(
        applyPlatformOabAction(plus.id, {
          action: "activate",
          actor: "plataforma-teste",
          accountKey: ACCOUNT,
          confirmVendorActive: false,
        }),
      ).rejects.toMatchObject({ status: 400, code: "CONFIRMATION_REQUIRED" });
      // O banco também recusa ACTIVE sem quem confirmou.
      await expect(
        prisma.monitoredOab.update({
          where: { id: plus.id },
          data: { sijStatus: "ACTIVE" },
        }),
      ).rejects.toThrow();

      await expect(
        addMonitoredOab({
          tenantId: T.fill,
          uf: "RS",
          number: OAB.basic,
          actorId,
        }),
      ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_OAB" });
      await expect(
        addMonitoredOab({ tenantId: T.fill, uf: "R", number: "12", actorId }),
      ).rejects.toMatchObject({ status: 400, code: "INVALID_OAB" });
      // Usuário de outro escritório não pode ser o titular.
      await expect(
        addMonitoredOab({
          tenantId: T.fill,
          uf: "SC",
          number: "1234",
          userId: actorId,
          actorId,
        }),
      ).rejects.toThrow(/não pertence/);
      // Um escritório não vê nem mexe na OAB do outro.
      expect(
        (await listMonitoredOabs(T.fill)).some((o) => o.id === basic.id),
      ).toBe(false);
      await expect(
        requestSijMonitoring({ tenantId: T.fill, id: basic.id, actorId }),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("backfill copia as OABs existentes como NONE, uma vez só", async () => {
      const userId = (
        await prisma.user.create({
          data: {
            name: "Advogada sintética",
            email: `adv-mj-${suffix}@exemplo.test`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            oabState: "PR",
            oabNumber: "70001",
            tenantMemberships: {
              // PR 1B: advogada pelo vínculo deste escritório.
              create: {
                tenantId: T.fill,
                role: "member",
                active: true,
                rbacStatus: "ACTIVE",
                legacyRole: "LAWYER",
              },
            },
          },
        })
      ).id;
      await prisma.lawyer.create({
        data: {
          tenantId: T.fill,
          name: "Parceiro sintético",
          oab: "OAB/SC 70.002",
          active: true,
        },
      });
      await prisma.setting.create({
        data: {
          tenantId: T.fill,
          key: "djen_oabs",
          value: JSON.stringify([
            { numero: "70001", uf: "PR" },
            { numero: "70003", uf: "MG" },
          ]),
        },
      });
      const first = await backfillMonitoredOabs(prisma, T.fill);
      expect(first).toEqual({ created: 3, candidates: 3 });
      const rows = await prisma.monitoredOab.findMany({
        where: { tenantId: T.fill, uf: { in: ["PR", "SC", "MG"] } },
        orderBy: { uf: "asc" },
      });
      expect(
        rows.map((r) => [r.uf, r.number, r.source, r.djenEnabled, r.sijStatus]),
      ).toEqual([
        ["MG", "70003", "DJEN", true, "NONE"],
        ["PR", "70001", "USER", true, "NONE"],
        ["SC", "70002", "LAWYER", false, "NONE"],
      ]);
      expect(rows.find((r) => r.uf === "PR")?.userId).toBe(userId);
      expect(await backfillMonitoredOabs(prisma, T.fill)).toEqual({
        created: 0,
        candidates: 3,
      });
    });
  },
);
