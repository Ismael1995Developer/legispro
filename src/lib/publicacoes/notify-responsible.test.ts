import { describe, expect, it, vi } from "vitest";

// Etapa 3C (A5): o aviso da Feature-058.8 saiu do lembrete e foi para a
// Central de notificações. As garantias são as mesmas: só o responsável
// ativo, sem o texto da publicação, idempotente e nunca lança.
const createReminder = vi.fn(async () => ({ id: 1 }));
vi.mock("@/lib/reminders/repository", () => ({
  createReminder: (...args: unknown[]) =>
    (createReminder as unknown as (...a: unknown[]) => unknown)(...args),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const grants = vi.hoisted(() => ({ processesView: true }));
vi.mock("@/lib/permissions/repository", () => ({
  getEffectivePermissions: async () =>
    new Map(
      grants.processesView
        ? [["processes:view", { scope: "SELF", isOverride: false }]]
        : [],
    ),
  getDepartmentPeerIds: async (id: number) => [id],
}));

import { notifyResponsibleOfPublication } from "./notify-responsible";

const NOW = new Date("2026-12-01T18:00:00Z");
const pub = {
  id: 77,
  tenantId: "t1",
  processId: 5,
  availableAt: new Date("2026-12-01T15:00:00Z"),
  category: "INTIMACAO",
};

function db(over: {
  process?: unknown;
  members?: unknown[];
  muted?: unknown[];
  inserted?: number;
}) {
  const createMany = vi.fn(async (args: { data: unknown[] }) => ({
    count: over.inserted ?? args.data.length,
  }));
  return {
    createMany,
    client: {
      process: {
        findFirst: async () =>
          "process" in over
            ? over.process
            : {
                id: 5,
                processNumber: "00012345620268190001",
                responsibleLawyerId: 9,
              },
      },
      tenant: { findFirst: async () => ({ entitlements: null }) },
      tenantMembership: {
        findMany: async () =>
          over.members ?? [{ userId: 9, user: { role: "LAWYER" } }],
      },
      legalNotificationPreference: { findMany: async () => over.muted ?? [] },
      legalNotification: { createMany },
    } as never,
  };
}

describe("aviso de publicação ao advogado responsável (Central, A5)", () => {
  it("avisa o responsável na Central, sem o texto e sem lembrete", async () => {
    createReminder.mockClear();
    const d = db({});
    expect(await notifyResponsibleOfPublication(pub, d.client, NOW)).toBe(true);
    expect(createReminder).not.toHaveBeenCalled();
    const [{ data, skipDuplicates }] = d.createMany.mock
      .calls[0] as unknown as [
      { data: Array<Record<string, unknown>>; skipDuplicates: boolean },
    ];
    expect(skipDuplicates).toBe(true);
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      tenantId: "t1",
      userId: 9,
      category: "PUBLICACOES",
      type: "PUBLICACAO_NOVA",
      sourceKey: "publication:77",
      processId: 5,
      publicationId: 77,
      sensitive: false,
    });
    // O CNJ e o cliente saem da leitura (identidade), não do texto gravado.
    expect(JSON.stringify(data[0])).not.toContain("0001234-56");
    expect(JSON.stringify(data[0])).not.toContain("intimad");
  });

  it("não repete para a mesma publicação (ON CONFLICT DO NOTHING)", async () => {
    const d = db({ inserted: 0 });
    expect(await notifyResponsibleOfPublication(pub, d.client, NOW)).toBe(
      false,
    );
  });

  it("sem processo, sem responsável, responsável fora do escritório ou sem acesso: não avisa", async () => {
    expect(
      await notifyResponsibleOfPublication(
        { ...pub, processId: null },
        db({}).client,
        NOW,
      ),
    ).toBe(false);
    expect(
      await notifyResponsibleOfPublication(
        pub,
        db({
          process: { id: 5, processNumber: "x", responsibleLawyerId: null },
        }).client,
        NOW,
      ),
    ).toBe(false);
    expect(
      await notifyResponsibleOfPublication(
        pub,
        db({ members: [] }).client,
        NOW,
      ),
    ).toBe(false);
    grants.processesView = false;
    try {
      expect(
        await notifyResponsibleOfPublication(pub, db({}).client, NOW),
      ).toBe(false);
    } finally {
      grants.processesView = true;
    }
  });

  it("publicação antiga não avisa (retroativo e redistribuição)", async () => {
    const d = db({});
    const old = { ...pub, availableAt: new Date("2026-11-01T15:00:00Z") };
    expect(await notifyResponsibleOfPublication(old, d.client, NOW)).toBe(
      false,
    );
    expect(d.createMany).not.toHaveBeenCalled();
  });

  it("preferência desligada: não avisa", async () => {
    const d = db({ muted: [{ userId: 9 }] });
    expect(await notifyResponsibleOfPublication(pub, d.client, NOW)).toBe(
      false,
    );
    expect(d.createMany).not.toHaveBeenCalled();
  });

  it("sigilosa: só o aviso, marcado como sensível", async () => {
    const d = db({});
    await notifyResponsibleOfPublication(
      { ...pub, category: "SIGILOSO" },
      d.client,
      NOW,
    );
    const [{ data }] = d.createMany.mock.calls[0] as unknown as [
      { data: Array<Record<string, unknown>> },
    ];
    expect(data[0]).toMatchObject({ sensitive: true });
    expect(data[0].title).toContain("sigilosa");
  });

  it("nunca lança, mesmo se o banco falhar", async () => {
    const boom = {
      process: {
        findFirst: async () => {
          throw new Error("db");
        },
      },
    } as never;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await notifyResponsibleOfPublication(pub, boom, NOW)).toBe(false);
    spy.mockRestore();
  });
});
