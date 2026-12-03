import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** A5.6 — em somente leitura o site não oferece horário novo. */
const getBookedSlots = vi.hoisted(() => vi.fn());
vi.mock("@/lib/booking/availability", () => ({
  ALL_TIME_SLOTS: ["09:00", "10:00"],
  isDateAvailable: () => true,
  getBookedSlots,
}));
vi.mock("@/lib/tenant/public-resolution", async () => ({
  ...(await vi.importActual<typeof import("@/lib/tenant/public-resolution")>(
    "@/lib/tenant/public-resolution",
  )),
  resolvePublicTenant: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { GET } = await import("./route");
const { resolvePublicTenant } = await import("@/lib/tenant/public-resolution");

const call = (readOnly: boolean) => {
  vi.mocked(resolvePublicTenant).mockResolvedValueOnce({
    tenantId: "t1",
    tenantSlug: "t1",
    readOnly,
  });
  return GET(
    new NextRequest(
      "http://localhost/api/website/availability?date=2030-01-01",
    ),
  ).then((res) => res.json());
};

describe("GET /api/website/availability", () => {
  beforeEach(() => {
    getBookedSlots.mockReset();
    getBookedSlots.mockResolvedValue(["09:00"]);
  });

  it("somente leitura: nenhum horário e mensagem ao visitante", async () => {
    const body = await call(true);
    expect(body.data.available).toBe(false);
    expect(body.data.availableSlots).toEqual([]);
    expect(body.data.reason).toMatch(/entre em contato diretamente/i);
    expect(getBookedSlots).not.toHaveBeenCalled();
  });

  it("normal: devolve os horários livres", async () => {
    const body = await call(false);
    expect(body.data.availableSlots).toEqual(["10:00"]);
  });
});
