import { beforeEach, describe, expect, it } from "vitest";
import {
  SLOW_REPORT_WINDOW_MS,
  resetSlowReports,
  shouldReportSlow,
  sqlTarget,
} from "./slow-query";

beforeEach(() => resetSlowReports());

describe("consulta lenta (Feature-046.6)", () => {
  it("um aviso por tabela+operação por janela", () => {
    const t0 = 1_000_000;
    expect(shouldReportSlow("SELECT Client", t0)).toBe(true);
    expect(shouldReportSlow("SELECT Client", t0 + 1_000)).toBe(false);
    expect(shouldReportSlow("SELECT Process", t0 + 1_000)).toBe(true);
    expect(shouldReportSlow("SELECT Client", t0 + SLOW_REPORT_WINDOW_MS)).toBe(
      true,
    );
  });

  it("só tabela e operação, nunca o conteúdo", () => {
    const sql = `SELECT "public"."Client"."id" FROM "public"."Client" WHERE "cpf" = $1 AND "name" = 'Fulana'`;
    expect(sqlTarget(sql)).toBe("SELECT Client");
    expect(sqlTarget(sql)).not.toContain("Fulana");
    expect(sqlTarget(`UPDATE "public"."Process" SET "x" = $1`)).toBe(
      "UPDATE Process",
    );
    expect(sqlTarget("BEGIN")).toBe("BEGIN ?");
  });
});
