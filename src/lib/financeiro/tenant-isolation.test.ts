/**
 * Isolamento entre escritórios nas operações financeiras novas (Fase 9).
 *
 * Prisma gravador: toda consulta é registrada e não encontra nada — do
 * ponto de vista do escritório A, o id de B não existe. Regras:
 *  1. toda leitura em modelo com tenant filtra pelo tenant da sessão;
 *  2. operação sobre id alheio responde 404 e não grava nada.
 * Dados fictícios; nenhum banco.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Call = { model: string; op: string; args: unknown };

const recorder = vi.hoisted(() => {
  const calls: Call[] = [];
  const READ_DEFAULTS: Record<string, unknown> = {
    findMany: [],
    findFirst: null,
    findUnique: null,
    count: 0,
    aggregate: { _sum: {}, _count: 0 },
    groupBy: [],
  };
  const model = (name: string) =>
    new Proxy(
      {},
      {
        get: (_t, op: string) => async (args: unknown) => {
          calls.push({ model: name, op, args });
          if (op in READ_DEFAULTS) return READ_DEFAULTS[op];
          if (op === "findFirstOrThrow" || op === "findUniqueOrThrow")
            throw Object.assign(new Error("não encontrado"), { status: 404 });
          return { id: 1, ...((args as { data?: object })?.data ?? {}) };
        },
      },
    );
  const client: Record<string, unknown> = new Proxy(
    {},
    {
      get: (_t, prop: string) => {
        if (prop === "$transaction")
          return async (fn: unknown) =>
            typeof fn === "function"
              ? (fn as (c: unknown) => unknown)(client)
              : Promise.all(fn as unknown[]);
        if (prop === "$queryRaw" || prop === "$executeRaw")
          return async (
            strings: TemplateStringsArray,
            ...values: unknown[]
          ) => {
            calls.push({
              model: "$raw",
              op: prop,
              args: { sql: strings.join("?"), values },
            });
            return prop === "$queryRaw" ? [] : 0;
          };
        if (prop === "then") return undefined;
        return model(prop);
      },
    },
  );
  return { calls, client };
});
vi.mock("@/lib/prisma", () => ({ prisma: recorder.client }));

import {
  createSettlement,
  listSettlements,
  reverseSettlement,
} from "./settlement";
import {
  createClientFee,
  deleteClientFee,
  listClientFees,
  updateClientFee,
} from "@/lib/processos/client-fee-repository";
import {
  createDistribution,
  createPlan,
  createProLaboreEvent,
  listPartners,
  updatePartner,
} from "@/lib/socios/service";
import {
  closeAssessment,
  computePeriod,
  listAssessments,
  markPreviouslyTaxed,
  reopenAssessment,
  transitionCandidates,
} from "@/lib/tributario/service";
import { getProfitabilityBreakdown } from "@/lib/rentabilidade/repository";
import { resolveRentabilidadePeriod } from "@/lib/rentabilidade/period";

const A = "tenant-a";
const OTHER_ID = 424242;
const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow
/** Modelos globais (sem tenant). */
const GLOBAL_MODELS = new Set(["taxRuleSet"]);
const READ_OPS = new Set([
  "findMany",
  "findFirst",
  "findUnique",
  "findFirstOrThrow",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
]);
const WRITE_OPS = new Set([
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
]);

function mentionsTenant(value: unknown): boolean {
  if (value === A) return true;
  if (Array.isArray(value)) return value.some(mentionsTenant);
  if (value && typeof value === "object")
    return Object.entries(value).some(
      ([k, v]) => (k === "tenantId" && v === A) || mentionsTenant(v),
    );
  return false;
}

function expectReadsScoped() {
  const unscoped = recorder.calls.filter((c) => {
    if (c.model === "$raw")
      return !mentionsTenant((c.args as { values: unknown[] }).values);
    if (!READ_OPS.has(c.op) || GLOBAL_MODELS.has(c.model)) return false;
    return !mentionsTenant((c.args as { where?: unknown })?.where);
  });
  expect(unscoped.map((c) => `${c.model}.${c.op}`)).toEqual([]);
}

const writes = () =>
  recorder.calls
    .filter((c) => WRITE_OPS.has(c.op))
    .map((c) => `${c.model}.${c.op}`);

async function expectNotFoundWithoutWrites(run: () => Promise<unknown>) {
  await expect(run()).rejects.toMatchObject({ status: 404 });
  expect(writes()).toEqual([]);
  expectReadsScoped();
}

beforeEach(() => {
  recorder.calls.length = 0;
});

describe("o gravador detecta violações", () => {
  it("consulta sem tenant e gravação são apontadas", async () => {
    const db = recorder.client as unknown as {
      financialEntry: {
        findMany: (a: unknown) => Promise<unknown>;
        update: (a: unknown) => Promise<unknown>;
      };
    };
    await db.financialEntry.findMany({ where: { id: OTHER_ID } });
    expect(() => expectReadsScoped()).toThrow();
    await db.financialEntry.update({ where: { id: OTHER_ID }, data: {} });
    expect(writes()).toEqual(["financialEntry.update"]);
  });
});

describe("liquidações", () => {
  it("listar de lançamento alheio: 404", () =>
    expectNotFoundWithoutWrites(() => listSettlements(OTHER_ID, A)));

  it("liquidar lançamento alheio: 404 sem gravar", () =>
    expectNotFoundWithoutWrites(() =>
      createSettlement(
        OTHER_ID,
        A,
        {
          kind: "pagamento",
          amount: 100,
          settledAt: "2027-01-10",
          requestKey: KEY,
        } as never,
        1,
      ),
    ));

  it("estornar liquidação alheia: 404 sem gravar", () =>
    expectNotFoundWithoutWrites(() =>
      reverseSettlement(OTHER_ID, A, "Estorno de teste fictício", 1),
    ));
});

describe("honorários do cliente", () => {
  it("listar de cliente alheio: 404", () =>
    expectNotFoundWithoutWrites(() => listClientFees(A, OTHER_ID)));

  it("criar para cliente alheio: 404 sem gravar", () =>
    expectNotFoundWithoutWrites(() =>
      createClientFee(
        A,
        {
          clientId: OTHER_ID,
          kind: "fixo",
          amount: 1000,
          isContingent: false,
        } as never,
        1,
      ),
    ));

  it("editar e excluir honorário alheio: 404 sem gravar", async () => {
    await expectNotFoundWithoutWrites(() =>
      updateClientFee(A, OTHER_ID, { amount: 10 } as never, 1),
    );
    await expectNotFoundWithoutWrites(() => deleteClientFee(A, OTHER_ID, 1));
  });
});

describe("sócios", () => {
  it("editar sócio alheio e criar plano para ele: 404 sem gravar", async () => {
    await expectNotFoundWithoutWrites(() =>
      updatePartner(A, OTHER_ID, { name: "Sócio Fictício" } as never, 1),
    );
    await expectNotFoundWithoutWrites(() =>
      createPlan(
        A,
        OTHER_ID,
        { mode: "fixo", amount: 1000, validFrom: "2027-01-01" } as never,
        1,
      ),
    );
  });

  it("pró-labore e distribuição para sócio alheio: 404 sem gravar", async () => {
    await expectNotFoundWithoutWrites(() =>
      createProLaboreEvent(
        A,
        {
          partnerId: OTHER_ID,
          competenceMonth: "2027-01",
          grossAmount: 5000,
          irrfAmount: 0,
          requestKey: KEY,
        } as never,
        1,
      ),
    );
    await expectNotFoundWithoutWrites(() =>
      createDistribution(
        A,
        {
          partnerId: OTHER_ID,
          amount: 1000,
          distributionDate: "2027-03-01",
          requestKey: KEY,
        } as never,
        1,
      ),
    );
  });

  it("listagem só do escritório", async () => {
    await listPartners(A);
    expectReadsScoped();
  });
});

describe("impostos", () => {
  it("fechar e reabrir apuração de outro escritório: 404 sem gravar", async () => {
    await expectNotFoundWithoutWrites(() =>
      closeAssessment(A, "2027-01", { createPaymentEntry: true }, 1),
    );
    await expectNotFoundWithoutWrites(() =>
      reopenAssessment(A, "2027-01", "Motivo fictício da reabertura", 1),
    );
  });

  it("marcar lançamentos alheios como tributados: 404 sem gravar", () =>
    expectNotFoundWithoutWrites(() =>
      markPreviouslyTaxed(
        A,
        { entryIds: [OTHER_ID], undo: false, accountantConfirmation: true },
        1,
      ),
    ));

  it("cálculo, listagem e transição só leem o escritório", async () => {
    await computePeriod(A, "2027-01");
    await listAssessments(A, "2027");
    await transitionCandidates(A);
    expectReadsScoped();
  });
});

describe("rentabilidade por corte", () => {
  it("cortes com rateio só leem o escritório", async () => {
    const range = resolveRentabilidadePeriod({ kind: "year", year: 2027 });
    await getProfitabilityBreakdown(
      range,
      { clientId: OTHER_ID },
      A,
      "area",
      true,
    );
    expectReadsScoped();
  });
});
