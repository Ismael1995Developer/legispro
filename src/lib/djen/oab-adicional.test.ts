/**
 * Feature-042: OAB adicional no DJEN. Plano inclui 1, cada extra soma +1, teto
 * de 5 por escritório. O limite vem da LeadForge pela ponte e é aplicado no
 * servidor (rota e consulta), nunca confiado ao navegador.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const settings = vi.hoisted(() => new Map<string, string>());
const tenantRow = vi.hoisted(() => ({ entitlements: null as unknown }));
// Bloco A2: a lista do DJEN passou a ser gravada na OAB unificada
// (`MonitoredOab`) com espelho em `Setting.djen_oabs`. Mock mínimo em memória
// das duas tabelas; as asserções abaixo continuam as originais.
const oabRows = vi.hoisted(
  () => [] as Array<{ uf: string; number: string; djenEnabled: boolean }>,
);
const prismaMock = vi.hoisted(() => {
  type Key = { uf: string; number: string };
  const mock: Record<string, unknown> = {
    tenant: {
      findUnique: vi.fn(async () => tenantRow),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
    monitoredOab: {
      findMany: vi.fn(async (args?: { where?: { djenEnabled?: boolean } }) =>
        oabRows.filter(
          (r) =>
            args?.where?.djenEnabled === undefined ||
            r.djenEnabled === args.where.djenEnabled,
        ),
      ),
      upsert: vi.fn(async (args: { where: { tenantId_uf_number: Key } }) => {
        const k = args.where.tenantId_uf_number;
        const row = oabRows.find((r) => r.uf === k.uf && r.number === k.number);
        if (row) row.djenEnabled = true;
        else oabRows.push({ uf: k.uf, number: k.number, djenEnabled: true });
      }),
      updateMany: vi.fn(async (args: { where: { NOT?: { OR: Key[] } } }) => {
        const keep = args.where.NOT?.OR ?? [];
        for (const r of oabRows)
          if (!keep.some((k) => k.uf === r.uf && k.number === r.number))
            r.djenEnabled = false;
      }),
    },
    setting: {
      upsert: vi.fn(
        async (args: { create: { key: string }; update: { value: string } }) =>
          settings.set(args.create.key, args.update.value),
      ),
      deleteMany: vi.fn(
        async (args: { where: { key: string | { in: string[] } } }) => {
          const key = args.where.key;
          for (const k of typeof key === "string" ? [key] : key.in)
            settings.delete(k);
        },
      ),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    $executeRaw: vi.fn(async () => 0),
  };
  mock.$transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn(mock));
  return mock as {
    tenant: {
      findUnique: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  } & Record<string, unknown>;
});
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/integracoes/settings", () => ({
  getSettings: vi.fn(async (keys: string[]) =>
    Object.fromEntries(
      keys.flatMap((k) => (settings.has(k) ? [[k, settings.get(k)!]] : [])),
    ),
  ),
  setSetting: vi.fn(async (key: string, value: string) => {
    settings.set(key, value);
  }),
  deleteSetting: vi.fn(async (key: string) => {
    settings.delete(key);
  }),
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  requireAdmin: vi.fn(async () => ({ id: 1 })),
}));
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: vi.fn(async () => ({ tenantId: "t1" })),
}));

import {
  DJEN_OABS_MAX,
  djenOabLimit,
  normalizeLimits,
} from "@/lib/modules/entitlements";
import {
  DJEN_KEYS,
  fetchPublicacoes,
  getDjenOabs,
  parseDjenOabList,
} from "./client";
import { PATCH } from "@/app/api/painel/integracoes/djen/route";
import { PUT as entitlementsPut } from "@/app/api/platform/tenants/[slug]/entitlements/route";

const plano = (djenOabs?: number) => ({
  modules: ["essencial", "processos"],
  ...(djenOabs === undefined ? {} : { limits: { djenOabs } }),
});

function patch(oabs: { numero: string; uf: string }[]) {
  return PATCH(
    new NextRequest("http://x/api/painel/integracoes/djen", {
      method: "PATCH",
      body: JSON.stringify({ oabs }),
    }),
  );
}

beforeEach(() => {
  settings.clear();
  oabRows.length = 0;
  tenantRow.entitlements = plano(1);
  vi.unstubAllGlobals();
});

describe("limite de OABs do plano", () => {
  it("1 inclusa, extras somam, teto 5; base antiga sem plano fica com o teto", () => {
    expect(djenOabLimit(plano())).toBe(1);
    expect(djenOabLimit(plano(3))).toBe(3);
    expect(djenOabLimit(plano(99))).toBe(DJEN_OABS_MAX);
    expect(djenOabLimit(plano(0))).toBe(1);
    expect(djenOabLimit(null)).toBe(DJEN_OABS_MAX);
  });

  it("a ponte só aceita djenOabs inteiro de 1 a 5", () => {
    expect(normalizeLimits(undefined)).toEqual({});
    expect(normalizeLimits({ djenOabs: 3 })).toEqual({ djenOabs: 3 });
    expect(normalizeLimits({ djenOabs: 6 })).toBeNull();
    expect(normalizeLimits({ djenOabs: 1.5 })).toBeNull();
    expect(normalizeLimits({ outro: 1 })).toBeNull();
  });

  it("a ponte grava o limite junto dos módulos e recusa limite inválido", async () => {
    process.env.LEGISPRO_PLATFORM_SECRET = "segredo-de-teste-da-ponte";
    const put = (body: unknown) =>
      entitlementsPut(
        new NextRequest("http://x/api/platform/tenants/a/entitlements", {
          method: "PUT",
          headers: { "x-platform-secret": "segredo-de-teste-da-ponte" },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ slug: "escritorio-a" }) },
      );
    expect(
      (await put({ modules: ["processos"], limits: { djenOabs: 7 } })).status,
    ).toBe(400);
    expect(
      (await put({ modules: ["processos"], limits: { djenOabs: 3 } })).status,
    ).toBe(200);
    // A5.6: a gravação passa por applyBridgeEntitlements (trava + auditoria).
    expect(prismaMock.tenant.update).toHaveBeenLastCalledWith({
      where: { id: undefined },
      data: {
        entitlements: {
          modules: ["essencial", "processos"],
          limits: { djenOabs: 3 },
        },
      },
    });
  });
});

describe("lista de OABs do DJEN", () => {
  it("lista ruim é descartada; repetida aparece uma vez", () => {
    expect(parseDjenOabList("não é json")).toEqual([]);
    expect(
      parseDjenOabList(
        JSON.stringify([
          { numero: "123", uf: "rs" },
          { numero: "0123", uf: "RS" },
          { numero: "x", uf: "RS" },
        ]),
      ),
    ).toEqual([{ numero: "123", uf: "RS" }]);
  });

  it("sem lista usa a OAB única antiga (nada se perde na migração)", async () => {
    settings.set(DJEN_KEYS.numero, "137760");
    settings.set(DJEN_KEYS.uf, "SC");
    expect(await getDjenOabs("t1")).toMatchObject({
      oabs: [{ numero: "137760", uf: "SC" }],
      fonte: "config",
      limit: 1,
    });
  });

  it("acima do limite do plano: 409 e nada é gravado", async () => {
    const res = await patch([
      { numero: "1", uf: "RS" },
      { numero: "2", uf: "RS" },
    ]);
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("OAB_LIMIT");
    expect(settings.has(DJEN_KEYS.lista)).toBe(false);
  });

  it("dentro do limite grava a lista e aposenta a OAB única antiga", async () => {
    tenantRow.entitlements = plano(2);
    settings.set(DJEN_KEYS.numero, "999");
    const res = await patch([
      { numero: "1", uf: "RS" },
      { numero: "2", uf: "sc" },
    ]);
    expect(res.status).toBe(200);
    expect(JSON.parse(settings.get(DJEN_KEYS.lista)!)).toEqual([
      { numero: "1", uf: "RS" },
      { numero: "2", uf: "SC" },
    ]);
    expect(settings.has(DJEN_KEYS.numero)).toBe(false);
  });

  it("consulta só as OABs dentro do limite e não repete publicação", async () => {
    tenantRow.entitlements = plano(2);
    settings.set(
      DJEN_KEYS.lista,
      JSON.stringify([
        { numero: "1", uf: "RS" },
        { numero: "2", uf: "RS" },
        { numero: "3", uf: "RS" },
      ]),
    );
    const item = (id: number, data: string) => ({
      id,
      data_disponibilizacao: data,
      siglaTribunal: "TJRS",
      tipoComunicacao: "Intimação",
    });
    const fetchMock = vi.fn(async (url: string) => {
      const numero = new URL(url).searchParams.get("numeroOab");
      const items =
        numero === "1"
          ? [item(10, "2026-11-10"), item(11, "2026-11-12")]
          : [item(11, "2026-11-12"), item(12, "2026-11-11")];
      return new Response(JSON.stringify({ items }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await fetchPublicacoes("t1", 15);
    const consultadas = fetchMock.mock.calls.map((c) =>
      new URL(c[0] as string).searchParams.get("numeroOab"),
    );
    expect(consultadas).toEqual(["1", "2"]);
    expect(out.map((p) => p.id)).toEqual([11, 12, 10]);
  });
});
