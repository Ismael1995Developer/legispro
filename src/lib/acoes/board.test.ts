import { describe, expect, it } from "vitest";
import {
  actionDepartmentWhere,
  andWhere,
  dueFilterWhere,
  UPCOMING_DAYS,
} from "./board";
import { buildLegalActionWhere } from "./repository";
import { legalActionFiltersSchema } from "./validation";
import {
  actionBoardPreferencesPatchSchema,
  readActionBoardPreferences,
} from "./board-preferences";

const today = "2026-12-02";
const midnight = (key: string) => new Date(`${key}T00:00:00.000Z`);
const open = { stage: { key: { notIn: ["CONCLUIDA", "CANCELADA"] } } };

describe("A5.1C — recortes de prazo (dia civil em SP)", () => {
  it("em andamento = fora das etapas terminais", () => {
    expect(dueFilterWhere("open", today)).toEqual(open);
  });

  it("atrasadas: prazo antes de hoje, só em andamento", () => {
    expect(dueFilterWhere("late", today)).toEqual({
      AND: [open, { dueDate: { lt: midnight("2026-12-02") } }],
    });
  });

  it("vencem hoje: só o dia de hoje", () => {
    expect(dueFilterWhere("today", today)).toEqual({
      AND: [
        open,
        {
          dueDate: {
            gte: midnight("2026-12-02"),
            lt: midnight("2026-12-03"),
          },
        },
      ],
    });
  });

  it(`próximos ${UPCOMING_DAYS} dias: de amanhã até o 7º dia, sem hoje`, () => {
    expect(dueFilterWhere("week", today)).toEqual({
      AND: [
        open,
        {
          dueDate: {
            gte: midnight("2026-12-03"),
            lt: midnight("2026-12-10"),
          },
        },
      ],
    });
  });
});

describe("A5.1C — composição dos filtros com o escopo", () => {
  const filters = (raw: Record<string, string>) =>
    legalActionFiltersSchema.parse(raw);

  it("andWhere descarta vazios e nunca mistura chaves", () => {
    expect(andWhere()).toEqual({});
    expect(andWhere({}, undefined, null)).toEqual({});
    expect(andWhere({ id: 1 })).toEqual({ id: 1 });
    const a = { OR: [{ id: 1 }] };
    const b = { OR: [{ id: 2 }] };
    expect(andWhere(a, b)).toEqual({ AND: [a, b] });
  });

  it("busca (OR) e departamento (OR) convivem: os dois ficam no AND", () => {
    const where = buildLegalActionWhere(
      "t1",
      filters({ q: "réplica", departmentId: "7" }),
    );
    expect(where).toEqual({
      AND: [
        expect.objectContaining({
          tenantId: "t1",
          OR: expect.arrayContaining([
            { title: { contains: "réplica", mode: "insensitive" } },
          ]),
        }),
        actionDepartmentWhere(7),
      ],
    });
  });

  it("departamento: o do processo; sem processo, o do cliente", () => {
    expect(actionDepartmentWhere(3)).toEqual({
      OR: [
        { process: { departmentId: 3 } },
        { processId: null, client: { departmentId: 3 } },
      ],
    });
  });

  it("withDue:false tira o indicador e o legado overdue, e mantém o resto", () => {
    const raw = { due: "late", overdue: "true", priority: "alta" };
    const withDue = JSON.stringify(buildLegalActionWhere("t1", filters(raw)));
    const without = buildLegalActionWhere("t1", filters(raw), {
      withDue: false,
    });
    expect(withDue).toContain('"lt"');
    expect(without).toEqual({ tenantId: "t1", priority: "alta" });
  });

  it("faixa de prazo e 'atrasadas' somam, não se sobrescrevem", () => {
    const where = buildLegalActionWhere(
      "t1",
      filters({ dueFrom: "2026-11-01", due: "late" }),
    ) as { AND: unknown[] };
    expect(where.AND[0]).toMatchObject({
      dueDate: { gte: midnight("2026-11-01") },
    });
    expect(JSON.stringify(where.AND[1])).toContain('"dueDate"');
  });

  it("filtros novos validam entrada", () => {
    expect(filters({ due: "" }).due).toBeUndefined();
    expect(filters({ mine: "true" }).mine).toBe(true);
    expect(filters({ mine: "1" }).mine).toBe(false);
    expect(() => filters({ due: "ontem" })).toThrow();
    expect(() => filters({ departmentId: "-1" })).toThrow();
  });
});

describe("A5.1C — preferência do quadro por escritório", () => {
  const raw = {
    modules: { atencao: true },
    actionsBoard: {
      t1: {
        view: "compact",
        sort: "priority",
        pipelineKey: "GERAL",
        mine: true,
      },
      t2: { view: "mosaico", sort: "??", pipelineKey: "../x", mine: "sim" },
    },
  };

  it("lê só a do escritório pedido", () => {
    expect(readActionBoardPreferences(raw, "t1")).toEqual({
      view: "compact",
      sort: "priority",
      pipelineKey: "GERAL",
      mine: true,
    });
  });

  it("valor quebrado ou escritório sem preferência = padrão", () => {
    const fallback = {
      view: "kanban",
      sort: "due_asc",
      pipelineKey: null,
      mine: false,
    };
    expect(readActionBoardPreferences(raw, "t2")).toEqual(fallback);
    expect(readActionBoardPreferences(raw, "t3")).toEqual(fallback);
    expect(readActionBoardPreferences(null, "t1")).toEqual(fallback);
    expect(readActionBoardPreferences([1], "t1")).toEqual(fallback);
  });

  it("PATCH estrito: nada de escritório, campo desconhecido ou vazio", () => {
    const parse = (body: unknown) =>
      actionBoardPreferencesPatchSchema.safeParse(body).success;
    expect(parse({ view: "list" })).toBe(true);
    expect(parse({ pipelineKey: "__TODAS__" })).toBe(true);
    expect(parse({ pipelineKey: null })).toBe(true);
    expect(parse({})).toBe(false);
    expect(parse({ tenantId: "t2", view: "list" })).toBe(false);
    expect(parse({ view: "grade" })).toBe(false);
    expect(parse({ pipelineKey: "a b" })).toBe(false);
  });
});
