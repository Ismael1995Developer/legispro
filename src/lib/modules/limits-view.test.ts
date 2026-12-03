import { describe, expect, it } from "vitest";
import type { LimitStatus } from "./limits";
import {
  formatBytes,
  headroomText,
  usageLevel,
  usagePercent,
  usageText,
} from "./limits-view";

const st = (over: Partial<LimitStatus>): LimitStatus => ({
  resource: "users",
  unit: "usuários",
  limit: 5,
  used: 2,
  remaining: 3,
  over: false,
  blocked: false,
  ...over,
});

describe("A5.7 — apresentação de limite × consumo", () => {
  it("nível: ok, perto (≥80%), no limite, acima, sem limite", () => {
    expect(usageLevel(st({}))).toBe("ok");
    expect(usageLevel(st({ used: 4, remaining: 1 }))).toBe("warn");
    expect(usageLevel(st({ used: 5, remaining: 0, blocked: true }))).toBe(
      "full",
    );
    expect(
      usageLevel(st({ used: 7, remaining: 0, blocked: true, over: true })),
    ).toBe("over");
    expect(usageLevel(st({ limit: null, remaining: null }))).toBe("unlimited");
    // cota 0 (ponte sem a cota): fechado, nunca "ok"
    expect(
      usageLevel(st({ limit: 0, used: 0, remaining: 0, blocked: true })),
    ).toBe("full");
  });

  it("texto usa a unidade certa de cada recurso", () => {
    expect(usageText(st({}))).toBe("2 de 5 usuários");
    expect(
      usageText(
        st({
          resource: "activeProcesses",
          unit: "processos",
          used: 3,
          limit: 30,
        }),
      ),
    ).toBe("3 de 30 processos");
    expect(
      usageText(
        st({
          resource: "storage",
          unit: "bytes",
          used: 1.5 * 1024 ** 3,
          limit: 2 * 1024 ** 3,
        }),
      ),
    ).toBe("1,50 GB de 2,00 GB");
  });

  it("excesso explica que nada foi apagado e que crescer está bloqueado", () => {
    const text = headroomText(
      st({ used: 7, remaining: 0, blocked: true, over: true }),
    );
    expect(text).toContain("2 acima do limite");
    expect(text).toContain("Nada foi apagado");
  });

  it("percentual limitado a 100 e cota 0 vira cheio", () => {
    expect(usagePercent(st({ used: 9, over: true }))).toBe(100);
    expect(usagePercent(st({ limit: 0, used: 0 }))).toBe(100);
    expect(usagePercent(st({ limit: null }))).toBe(0);
    expect(usagePercent(st({ used: 1, limit: 4 }))).toBe(25);
  });

  it("formatBytes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1,50 KB");
    expect(formatBytes(5 * 1024 ** 2)).toBe("5,00 MB");
  });
});
