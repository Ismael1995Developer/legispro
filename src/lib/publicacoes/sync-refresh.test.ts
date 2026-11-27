/**
 * BUG-005 (docs/reliability/BUGS.md) — o sync do SIJ nunca desfaz trabalho
 * humano. Corrida reproduzida: o sync LEU a publicação como NOVA, mas uma
 * pessoa a triou antes da gravação. O vínculo automático não pode
 * sobrescrever a decisão.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { refreshSeenPublication } = await import("./sync");

type Row = {
  id: number;
  tenantId: string;
  status: string;
  processId: number | null;
  lastSeenAt?: Date;
};

/** Dublê que aplica o `where` contra o estado REAL (como o Postgres faz). */
function fakeDb(row: Row) {
  const updateMany = vi.fn(
    async ({ where, data }: { where: Partial<Row>; data: Partial<Row> }) => {
      const matches = Object.entries(where).every(
        ([k, v]) => row[k as keyof Row] === v,
      );
      if (!matches) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  );
  return { db: { courtPublication: { updateMany } } as never, updateMany };
}

const item = {
  text: "texto",
  textHash: "h1",
  payload: {},
  category: "INTIMACAO",
  remoteViewed: false,
} as never;

describe("refreshSeenPublication — BUG-005", () => {
  it("triagem humana feita depois da leitura é preservada (não vira VINCULADA)", async () => {
    // Estado REAL: a pessoa já descartou. O sync leu antes (NOVA).
    const row: Row = {
      id: 1,
      tenantId: "t",
      status: "DESCARTADA",
      processId: null,
    };
    const { db } = fakeDb(row);

    const result = await refreshSeenPublication(
      db,
      { id: 1, tenantId: "t", status: "NOVA", textHash: "h1" },
      item,
      42,
      new Date(),
    );

    expect(row.status).toBe("DESCARTADA");
    expect(row.processId).toBeNull();
    expect(result.linked).toBe(false);
    // O "visto em" continua sendo atualizado.
    expect(row.lastSeenAt).toBeInstanceOf(Date);
  });

  it("publicação ainda NOVA é vinculada normalmente", async () => {
    const row: Row = { id: 2, tenantId: "t", status: "NOVA", processId: null };
    const { db } = fakeDb(row);

    const result = await refreshSeenPublication(
      db,
      { id: 2, tenantId: "t", status: "NOVA", textHash: "h1" },
      item,
      42,
      new Date(),
    );

    expect(row).toMatchObject({ status: "VINCULADA", processId: 42 });
    expect(result.linked).toBe(true);
  });
});
