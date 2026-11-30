/**
 * Fluxo comercial do SIJ — partes sem banco: limites do plano vindos da
 * LeadForge, janela/fatias do retroativo, chamado na LeadForge (conteúdo,
 * idempotência, backoff) e textos da tela.
 */
import { describe, expect, it, vi } from "vitest";
import {
  normalizeLimits,
  sijPlanLimits,
  SIJ_OABS_DEFAULT,
  SIJ_RETRO_MONTHS_DEFAULT,
} from "@/lib/modules/entitlements";
import { retroSlices, retroWindow } from "./retro";
import { deactivationReason, deliverActivationTicket } from "./activation";
import { activationLine } from "@/components/painel/OabsMonitoradasCard";
import { retroLabel } from "@/components/painel/EscritorioInicial";

describe("limites do SIJ vindos da LeadForge", () => {
  it("sem valor: 1 OAB e 3 meses; com valor válido: o da LeadForge", () => {
    expect(sijPlanLimits(null)).toEqual({
      oabs: SIJ_OABS_DEFAULT,
      retroMonths: SIJ_RETRO_MONTHS_DEFAULT,
    });
    expect(
      sijPlanLimits({
        modules: ["sij"],
        limits: { sijOabs: 3, sijRetroMonths: 6 },
      }),
    ).toEqual({ oabs: 3, retroMonths: 6 });
    expect(
      sijPlanLimits({ limits: { sijOabs: 999, sijRetroMonths: 0 } }),
    ).toEqual({ oabs: 1, retroMonths: 3 });
  });

  it("a ponte aceita sijOabs (0–50) e sijRetroMonths (1–12) e recusa fora da faixa", () => {
    expect(normalizeLimits({ sijOabs: 2, sijRetroMonths: 3 })).toEqual({
      sijOabs: 2,
      sijRetroMonths: 3,
    });
    expect(normalizeLimits({ sijOabs: 51 })).toBeNull();
    expect(normalizeLimits({ sijRetroMonths: 13 })).toBeNull();
    expect(normalizeLimits({ sijOabs: 1.5 })).toBeNull();
  });
});

describe("janela do retroativo", () => {
  const now = new Date("2026-11-20T15:00:00Z");

  it("3 meses terminando hoje, em fatias de até 30 dias, sem buraco nem sobreposição", () => {
    const window = retroWindow(3, now);
    expect(window).toEqual({ from: "2026-08-20", to: "2026-11-20" });
    const slices = retroSlices(window, null);
    expect(slices[0]!.from).toBe("2026-08-20");
    expect(slices.at(-1)!.to).toBe("2026-11-20");
    for (let i = 1; i < slices.length; i++) {
      const prev = new Date(`${slices[i - 1]!.to}T00:00:00Z`);
      prev.setUTCDate(prev.getUTCDate() + 1);
      expect(slices[i]!.from).toBe(prev.toISOString().slice(0, 10));
    }
  });

  it("retoma do dia seguinte ao checkpoint", () => {
    const window = retroWindow(3, now);
    const slices = retroSlices(window, "2026-10-18");
    expect(slices[0]!.from).toBe("2026-10-19");
    expect(retroSlices(window, "2026-11-20")).toEqual([]);
  });
});

/** Banco mínimo em memória para o chamado (só o que a função usa). */
function fakeDb(
  overrides: Partial<{
    ticketStatus: string;
    ticketAttempts: number;
    ticketChannel: string | null;
    operation: string;
    requestedById: number | null;
    userEmail: string;
  }> = {},
) {
  const row = {
    id: 7,
    status: "OPEN",
    operation: overrides.operation ?? "ACTIVATE",
    reason:
      overrides.operation === "DEACTIVATE" ? "SUBSCRIPTION_CANCELED" : null,
    ticketStatus: overrides.ticketStatus ?? "PENDING",
    ticketAttempts: overrides.ticketAttempts ?? 0,
    ticketChannel: overrides.ticketChannel ?? (null as string | null),
    ticketNextAt: new Date(0),
    ticketError: null as string | null,
    ticketId: null as string | null,
    idempotencyKey: "sij-activation:abc-123",
    slaDueAt: new Date("2026-11-21T15:00:00Z"),
    requestedById:
      overrides.requestedById === undefined ? 5 : overrides.requestedById,
    tenant: { slug: "escritorio-x" },
    monitoredOab: {
      uf: "RS",
      number: "123456",
      label: "Dra. Sintética",
      sijStatus: "REQUESTED",
    },
    retro: { kind: "FREE", months: 3, status: "WAITING_ACTIVATION" },
  };
  const db = {
    sijActivationRequest: {
      updateMany: vi.fn(
        async (args: {
          where: { ticketStatus: string; ticketNextAt: { lte: Date } };
          data: { ticketNextAt: Date };
        }) => {
          const ok =
            row.status === "OPEN" &&
            row.ticketStatus === args.where.ticketStatus &&
            row.ticketNextAt <= args.where.ticketNextAt.lte;
          if (ok) row.ticketNextAt = args.data.ticketNextAt;
          return { count: ok ? 1 : 0 };
        },
      ),
      findUniqueOrThrow: vi.fn(async () => row),
      update: vi.fn(async (args: { data: Record<string, unknown> }) => {
        Object.assign(row, args.data);
        return row;
      }),
    },
    user: {
      findUnique: vi.fn(async () => ({
        name: "Admin X",
        email: overrides.userEmail ?? "admin@x.test",
        status: "ACTIVE",
      })),
    },
  };
  return { db: db as never, row };
}

const config = { baseUrl: "https://leadforge.test", secret: "s" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

/** LeadForge simulada: `structured` responde ao canal novo, `support` ao suporte. */
function leadforge(structured: () => Response, support?: () => Response) {
  return vi.fn(async (url: string) =>
    url.includes("/sij/v1/ativacoes")
      ? structured()
      : (support ?? (() => json({ request: { id: "S-1" } })))(),
  );
}

const body = (fetchImpl: ReturnType<typeof vi.fn>, n = 0) =>
  JSON.parse(
    String(
      (fetchImpl.mock.calls[n] as unknown as [string, RequestInit])[1].body,
    ),
  );

describe("chamado na LeadForge (Feature-063)", () => {
  const now = new Date("2026-11-20T15:00:00Z");

  it("canal estruturado: OAB, nome profissional, retroativo, prazo e solicitante autenticado; sem dado de processo", async () => {
    const { db, row } = fakeDb();
    const fetchImpl = leadforge(() => json({ created: true, ticketId: "T-9" }));
    expect(
      await deliverActivationTicket(7, {
        db,
        config,
        fetchImpl: fetchImpl as never,
        now,
      }),
    ).toBe("OPEN");
    expect(row).toMatchObject({
      ticketStatus: "OPEN",
      ticketChannel: "STRUCTURED",
      ticketId: "T-9",
    });
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toContain(
      "/api/platform/legispro/sij/v1/ativacoes?tenantSlug=escritorio-x",
    );
    const sent = body(fetchImpl);
    expect(sent).toMatchObject({
      version: 1,
      requestId: 7,
      idempotencyKey: "sij-activation:abc-123",
      operation: "ACTIVATE",
      oab: { uf: "RS", number: "123456" },
      professionalName: "Dra. Sintética",
      retro: { kind: "FREE", months: 3 },
      requester: { name: "Admin X", email: "admin@x.test" },
    });
    expect(JSON.stringify(sent)).not.toMatch(/processo n|intima|texto/i);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("e-mail do solicitante nunca vazio nem inventado: inválido sai do corpo", async () => {
    const { db } = fakeDb({ userEmail: "" });
    const fetchImpl = leadforge(() => json({ created: true }));
    await deliverActivationTicket(7, {
      db,
      config,
      fetchImpl: fetchImpl as never,
      now,
    });
    expect(body(fetchImpl)).not.toHaveProperty("requester");
  });

  it("rota estruturada ainda não publicada (404): reserva pelo suporte, com o mesmo id, e o canal fica travado", async () => {
    const { db, row } = fakeDb();
    const fetchImpl = leadforge(() => json({ error: "nao existe" }, 404));
    expect(
      await deliverActivationTicket(7, {
        db,
        config,
        fetchImpl: fetchImpl as never,
        now,
      }),
    ).toBe("OPEN");
    expect(row).toMatchObject({ ticketChannel: "SUPPORT", ticketId: "S-1" });
    const support = body(fetchImpl, 1);
    expect(support).toMatchObject({
      category: "PLAN",
      idempotencyKey: "sij-activation:abc-123",
      requester: { email: "admin@x.test" },
    });
    expect(support.description).toContain("24 horas");
  });

  it("404 sem solicitante autenticado: não usa o suporte (exigiria e-mail) e fica pendente", async () => {
    const { db, row } = fakeDb({ requestedById: null });
    const fetchImpl = leadforge(() => json({}, 404));
    expect(
      await deliverActivationTicket(7, {
        db,
        config,
        fetchImpl: fetchImpl as never,
        now,
      }),
    ).toBe("PENDING");
    expect(row.ticketError).toBe("NO_REQUESTER_EMAIL");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("erro 5xx ou rede no canal estruturado: NÃO cai na reserva (a LeadForge pode ter gravado); repete com backoff", async () => {
    const { db, row } = fakeDb();
    const fetchImpl = leadforge(() => json({ code: "UPSTREAM" }, 503));
    expect(
      await deliverActivationTicket(7, {
        db,
        config,
        fetchImpl: fetchImpl as never,
        now,
      }),
    ).toBe("PENDING");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(row.ticketChannel).toBeNull();
    expect(row.ticketNextAt.getTime()).toBe(now.getTime() + 60_000);
    // Antes do prazo de nova tentativa: não chama de novo.
    expect(
      await deliverActivationTicket(7, {
        db,
        config,
        fetchImpl: fetchImpl as never,
        now,
      }),
    ).toBe("SKIPPED");
  });

  it("canal já gravado nunca troca; chamado já aberto não reenvia; reserva desligável", async () => {
    const supportOnly = fakeDb({ ticketChannel: "SUPPORT" });
    const fetchImpl = leadforge(() => json({ created: true }));
    await deliverActivationTicket(7, {
      db: supportOnly.db,
      config,
      fetchImpl: fetchImpl as never,
      now,
    });
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toContain(
      "/suporte",
    );

    const opened = fakeDb({ ticketStatus: "OPEN" });
    const never = vi.fn();
    expect(
      await deliverActivationTicket(7, {
        db: opened.db,
        config,
        fetchImpl: never as never,
        now,
      }),
    ).toBe("SKIPPED");
    expect(never).not.toHaveBeenCalled();

    vi.stubEnv("LEADFORGE_SIJ_SUPPORT_FALLBACK", "0");
    try {
      const off = fakeDb();
      const notFound = leadforge(() => json({}, 404));
      expect(
        await deliverActivationTicket(7, {
          db: off.db,
          config,
          fetchImpl: notFound as never,
          now,
        }),
      ).toBe("PENDING");
      expect(notFound).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("desativação: operação e motivo no corpo; sem a ponte, pendente com o motivo", async () => {
    const { db } = fakeDb({ operation: "DEACTIVATE", requestedById: null });
    const fetchImpl = leadforge(() => json({ created: true }));
    await deliverActivationTicket(7, {
      db,
      config,
      fetchImpl: fetchImpl as never,
      now,
    });
    expect(body(fetchImpl)).toMatchObject({
      operation: "DEACTIVATE",
      reason: "SUBSCRIPTION_CANCELED",
    });
    const missing = fakeDb();
    expect(
      await deliverActivationTicket(7, { db: missing.db, config: null }),
    ).toBe("PENDING");
    expect(missing.row.ticketError).toBe("BRIDGE_NOT_CONFIGURED");
  });
});

describe("quando tirar a OAB do fornecedor", () => {
  const sij = { modules: ["essencial", "processos", "sij"] };
  it("cancelamento, reembolso e SIJ fora do plano; pagamento pendente e suspensão NÃO", () => {
    expect(
      deactivationReason({
        status: "CANCELED",
        accessBlock: null,
        entitlements: sij,
      }),
    ).toBe("SUBSCRIPTION_CANCELED");
    expect(
      deactivationReason({
        status: "ACTIVE",
        accessBlock: "refund",
        entitlements: sij,
      }),
    ).toBe("REFUND");
    expect(
      deactivationReason({
        status: "ACTIVE",
        accessBlock: null,
        entitlements: { modules: ["essencial", "processos"] },
      }),
    ).toBe("SIJ_REMOVED");
    expect(
      deactivationReason({
        status: "ACTIVE",
        accessBlock: "awaiting_payment",
        entitlements: sij,
      }),
    ).toBeNull();
    expect(
      deactivationReason({
        status: "SUSPENDED",
        accessBlock: null,
        entitlements: sij,
      }),
    ).toBeNull();
    expect(
      deactivationReason({
        status: "ACTIVE",
        accessBlock: null,
        entitlements: null,
      }),
    ).toBeNull();
  });
});

describe("textos da tela", () => {
  it("retroativo com o período da LeadForge, padrão três meses", () => {
    expect(retroLabel(3)).toBe(
      "Buscar minhas informações jurídicas dos últimos três meses",
    );
    expect(retroLabel(4)).toContain("últimos 4 meses");
  });

  it("OAB cadastrada e encerramento aparecem para o cliente", () => {
    const base = {
      id: 1,
      monitoredOabId: 1,
      status: "OPEN",
      ticketStatus: "OPEN",
      slaDueAt: "2026-11-21T15:00:00Z",
      retro: null,
    };
    expect(
      activationLine({ ...base, operation: "ACTIVATE" }, "REGISTERED"),
    ).toContain("OAB cadastrada: ativação em andamento");
    expect(
      activationLine({ ...base, operation: "DEACTIVATE" }, "ACTIVE"),
    ).toContain("Encerramento");
  });

  it("acompanhamento mostra prazo e retroativo, sem dizer 'monitorada'", () => {
    const line = activationLine({
      id: 1,
      monitoredOabId: 1,
      status: "OPEN",
      ticketStatus: "OPEN",
      slaDueAt: "2026-11-21T15:00:00Z",
      retro: {
        kind: "FREE",
        months: 3,
        status: "WAITING_ACTIVATION",
        summary: null,
      },
    });
    expect(line).toContain("24 h");
    expect(line).toContain("retroativo começa após a ativação");
    expect(line).not.toMatch(/monitorada/);
  });
});
