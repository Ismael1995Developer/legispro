import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { buildEventBody, LEGISPRO_EVENT_MARK } from "./google";

describe("buildEventBody — marca de origem (Feature-031.5)", () => {
  const input = {
    summary: "Audiência",
    start: new Date("2026-09-30T17:30:00.000Z"),
    allDay: false,
  };

  it("todo evento publicado leva a marca do LegisPro (criação e atualização)", () => {
    for (const mode of ["insert", "patch"] as const) {
      const body = buildEventBody(input as never, mode);
      expect(body.extendedProperties).toEqual({
        private: { [LEGISPRO_EVENT_MARK]: "1" },
      });
    }
  });
});
