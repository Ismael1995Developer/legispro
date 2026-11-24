import { describe, expect, it, vi } from "vitest";

const createReminder = vi.fn(async () => ({ id: 1 }));
vi.mock("@/lib/reminders/repository", () => ({
  createReminder: (...args: unknown[]) =>
    (createReminder as unknown as (...a: unknown[]) => unknown)(...args),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  PUBLICATION_MARK,
  notifyResponsibleOfPublication,
} from "./notify-responsible";

const pub = {
  id: 77,
  tenantId: "t1",
  processId: 5,
  availableAt: new Date("2026-12-01T15:00:00Z"),
};

function db(over: { process?: unknown; member?: unknown; existing?: unknown }) {
  return {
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
    tenantMembership: {
      findFirst: async () => ("member" in over ? over.member : { id: "m1" }),
    },
    entityReminder: {
      findFirst: async () => ("existing" in over ? over.existing : null),
    },
  } as never;
}

describe("aviso de publicação ao advogado responsável", () => {
  it("cria um lembrete para o responsável, sem o texto da publicação", async () => {
    createReminder.mockClear();
    expect(await notifyResponsibleOfPublication(pub, db({}))).toBe(true);
    expect(createReminder).toHaveBeenCalledTimes(1);
    const [input, tenantId] = createReminder.mock.calls[0] as unknown as [
      {
        targetType: string;
        targetId: number;
        assignedUserId: number;
        title: string;
        description: string;
      },
      string,
    ];
    expect(tenantId).toBe("t1");
    expect(input).toMatchObject({
      targetType: "PROCESS",
      targetId: 5,
      assignedUserId: 9,
    });
    expect(input.title).toContain("00012345620268190001");
    expect(input.description).toContain(PUBLICATION_MARK(77));
  });

  it("não repete para a mesma publicação (idempotente)", async () => {
    createReminder.mockClear();
    expect(
      await notifyResponsibleOfPublication(pub, db({ existing: { id: 1 } })),
    ).toBe(false);
    expect(createReminder).not.toHaveBeenCalled();
  });

  it("sem processo, sem responsável ou responsável fora do escritório: não avisa", async () => {
    createReminder.mockClear();
    expect(
      await notifyResponsibleOfPublication({ ...pub, processId: null }, db({})),
    ).toBe(false);
    expect(
      await notifyResponsibleOfPublication(
        pub,
        db({
          process: { id: 5, processNumber: "x", responsibleLawyerId: null },
        }),
      ),
    ).toBe(false);
    expect(
      await notifyResponsibleOfPublication(pub, db({ member: null })),
    ).toBe(false);
    expect(createReminder).not.toHaveBeenCalled();
  });

  it("nunca lança, mesmo se o banco falhar", async () => {
    const boom = {
      process: {
        findFirst: async () => {
          throw new Error("db");
        },
      },
    } as never;
    expect(await notifyResponsibleOfPublication(pub, boom)).toBe(false);
  });
});
