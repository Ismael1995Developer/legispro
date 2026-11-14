import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const sweepDueReminders = vi.hoisted(() => vi.fn());
const tenantFindMany = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: { tenant: { findMany: tenantFindMany } },
}));
vi.mock("@/lib/agenda/reminder-repository", () => ({ sweepDueReminders }));

import { POST } from "./route";

const call = (secret?: string) =>
  POST(
    new NextRequest("https://app.test/api/cron/agenda-reminders", {
      method: "POST",
      headers: secret ? { "x-cron-secret": secret } : {},
    }),
  );

describe("POST /api/cron/agenda-reminders — Feature-031.5", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "segredo-de-teste-com-tamanho";
    tenantFindMany.mockResolvedValue([
      { id: "t1" },
      { id: "t2" },
      { id: "t3" },
    ]);
  });

  it("recusa sem o segredo, com segredo errado e com tamanho diferente", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("errado")).status).toBe(401);
    expect((await call("segredo-de-teste-com-tamanhx")).status).toBe(401);
    expect(sweepDueReminders).not.toHaveBeenCalled();
  });

  it("sem CRON_SECRET a rota fica desativada (503)", async () => {
    process.env.CRON_SECRET = "";
    expect((await call("qualquer")).status).toBe(503);
  });

  it("erro em um escritório não interrompe os seguintes e a resposta é 500", async () => {
    sweepDueReminders
      .mockResolvedValueOnce({ sent: 2, failed: 0, skipped: 1 })
      .mockRejectedValueOnce(new Error("banco indisponível"))
      .mockResolvedValueOnce({ sent: 1, failed: 0, skipped: 0 });

    const res = await call("segredo-de-teste-com-tamanho");
    const body = await res.json();

    expect(sweepDueReminders).toHaveBeenCalledTimes(3); // t3 rodou mesmo com t2 falhando
    expect(res.status).toBe(500);
    expect(body).toMatchObject({ ok: false, tenantsFailed: 1, sent: 3 });
  });

  it("todos os escritórios bem-sucedidos: 200", async () => {
    sweepDueReminders.mockResolvedValue({ sent: 1, failed: 0, skipped: 0 });

    const res = await call("segredo-de-teste-com-tamanho");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ok: true,
      tenantsFailed: 0,
      sent: 3,
    });
  });
});
