/** A6.1 (Feature-068): regras puras da medição de consumo. Sem banco nem rede. */
import { describe, expect, it } from "vitest";
import {
  aggregateSijUsage,
  isLegacySync,
  parseUsagePeriod,
  type IngestRunRow,
} from "./usage-contract";

const run = (over: Partial<IngestRunRow> & { at: string }): IngestRunRow => {
  const { at, ...rest } = over;
  const startedAt = new Date(at);
  return {
    trigger: "CRON",
    status: "OK",
    startedAt,
    finishedAt: new Date(startedAt.getTime() + 60_000),
    apiCalls: 1,
    pages: 1,
    itemsReceived: 0,
    itemsNew: 0,
    itemsChanged: 0,
    itemsInvalid: 0,
    itemsDelivered: 0,
    itemsUnassigned: 0,
    itemsConflict: 0,
    errorCode: null,
    ...rest,
  };
};
const ONE_DAY = { from: "2026-12-02", to: "2026-12-02" };

describe("período", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  it("aceita até 92 dias, inclusivo, terminando hoje", () => {
    expect(parseUsagePeriod("2026-12-14", "2026-12-14", now)).not.toBeNull();
    expect(parseUsagePeriod("2026-09-14", "2026-12-14", now)).not.toBeNull();
    expect(parseUsagePeriod("2026-09-13", "2026-12-14", now)).toBeNull();
  });
  it.each([
    [null, "2026-12-01"],
    ["2026-12-01", null],
    ["2026-12-02", "2026-12-01"],
    ["2026-02-30", "2026-03-01"],
    ["01/12/2026", "2026-12-02"],
    ["2026-12-14", "2026-12-15"],
  ])("recusa %s a %s", (from, to) => {
    expect(parseUsagePeriod(from, to, now)).toBeNull();
  });
  it("o dia de hoje é o de São Paulo, não o de UTC", () => {
    const lateNight = new Date("2026-12-15T01:00:00Z"); // 22h do dia 14
    expect(parseUsagePeriod("2026-12-14", "2026-12-15", lateNight)).toBeNull();
  });
});

describe("agregação do SIJ", () => {
  it("agrupa pelo dia de São Paulo", () => {
    const { days } = aggregateSijUsage(
      { from: "2026-12-01", to: "2026-12-02" },
      [
        run({ at: "2026-12-02T02:59:00Z", apiCalls: 3 }), // 23h59 do dia 1
        run({ at: "2026-12-02T03:00:00Z", apiCalls: 5 }), // 0h do dia 2
      ],
      [],
    );
    expect(days.map((d) => [d.day, d.calls])).toEqual([
      ["2026-12-01", 3],
      ["2026-12-02", 5],
    ]);
  });

  it("dia sem execução é zero medido", () => {
    const { totals } = aggregateSijUsage(ONE_DAY, [], []);
    expect(totals).toMatchObject({ calls: 0, measurement: "MEASURED" });
  });

  it("falha comum conta as chamadas feitas", () => {
    const { totals } = aggregateSijUsage(
      ONE_DAY,
      [
        run({
          at: "2026-12-02T12:00:00Z",
          status: "FAILED",
          errorCode: "UPSTREAM",
          apiCalls: 4,
        }),
      ],
      [],
    );
    expect(totals).toMatchObject({
      calls: 4,
      measurement: "MEASURED",
      runs: { total: 1, failed: 1, unmeasured: 0 },
    });
  });

  it("execução abandonada não vira zero", () => {
    const abandoned = run({
      at: "2026-12-02T12:00:00Z",
      status: "FAILED",
      errorCode: "ABANDONED",
      apiCalls: 0,
    });
    expect(aggregateSijUsage(ONE_DAY, [abandoned], []).totals).toMatchObject({
      calls: null,
      callsByTrigger: null,
      measurement: "UNAVAILABLE",
      reasons: ["RUN_ABANDONED"],
    });
    const withOther = aggregateSijUsage(
      ONE_DAY,
      [abandoned, run({ at: "2026-12-02T15:00:00Z", apiCalls: 2 })],
      [],
    );
    expect(withOther.totals).toMatchObject({
      calls: 2,
      measurement: "PARTIAL",
      reasons: ["RUN_ABANDONED"],
    });
  });

  it("execução em andamento deixa o dia parcial", () => {
    const { totals } = aggregateSijUsage(
      ONE_DAY,
      [
        run({ at: "2026-12-02T12:00:00Z", apiCalls: 2 }),
        run({
          at: "2026-12-02T15:00:00Z",
          status: "RUNNING",
          finishedAt: null,
          apiCalls: 0,
        }),
      ],
      [],
    );
    expect(totals).toMatchObject({
      calls: 2,
      measurement: "PARTIAL",
      reasons: ["RUN_IN_PROGRESS"],
    });
  });

  it("redistribuição não é consumo nem torna o dia medido", () => {
    const { totals } = aggregateSijUsage(
      ONE_DAY,
      [run({ at: "2026-12-02T12:00:00Z", trigger: "REDISTRIBUTE" })],
      [{ trigger: "CRON", startedAt: new Date("2026-12-02T12:00:30Z") }],
    );
    expect(totals).toMatchObject({
      calls: null,
      measurement: "UNAVAILABLE",
      reasons: ["LEGACY_SYNC_NOT_METERED"],
    });
  });

  it("retroativo entra uma vez, separado por gatilho", () => {
    const { totals } = aggregateSijUsage(
      ONE_DAY,
      [
        run({ at: "2026-12-02T12:00:00Z", apiCalls: 2 }),
        run({ at: "2026-12-02T13:00:00Z", trigger: "RETRO", apiCalls: 7 }),
        run({ at: "2026-12-02T14:00:00Z", trigger: "MANUAL", apiCalls: 1 }),
      ],
      [],
    );
    expect(totals.calls).toBe(10);
    expect(totals.callsByTrigger).toEqual({ cron: 2, manual: 1, retro: 7 });
  });
});

describe("sincronização antiga × entrega da central", () => {
  const row = (at: string, trigger = "CRON") => ({
    trigger,
    startedAt: new Date(at),
  });

  it("entrega dentro da execução central não é leitura extra", () => {
    const central = [run({ at: "2026-12-02T12:00:00Z" })];
    expect(isLegacySync(row("2026-12-02T12:00:30Z"), central)).toBe(false);
    expect(isLegacySync(row("2026-12-02T12:05:00Z"), central)).toBe(true);
  });

  it("entrega que atravessou a meia-noite usa a execução do dia anterior", () => {
    const { totals } = aggregateSijUsage(
      ONE_DAY,
      [run({ at: "2026-12-02T02:59:30Z", apiCalls: 9 })], // dia 1 em SP
      [row("2026-12-02T03:00:10Z")],
    );
    expect(totals).toMatchObject({ calls: 0, measurement: "MEASURED" });
  });

  it("retroativo só explica entrega MANUAL", () => {
    const central = [run({ at: "2026-12-02T12:00:00Z", trigger: "RETRO" })];
    expect(isLegacySync(row("2026-12-02T12:00:30Z", "MANUAL"), central)).toBe(
      false,
    );
    expect(isLegacySync(row("2026-12-02T12:00:30Z", "CRON"), central)).toBe(
      true,
    );
  });
});
