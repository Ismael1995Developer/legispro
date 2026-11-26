import { describe, expect, it } from "vitest";
import {
  recordApiCall,
  resetTrafficForTests,
  trafficSnapshot,
} from "./traffic";

describe("amostra de tráfego do dashboard", () => {
  it("não publica percentil com amostra pequena", () => {
    resetTrafficForTests();
    recordApiCall(100, false, 1_000);
    expect(trafficSnapshot(1_000)).toBeNull();
  });

  it("calcula p95, p99 e a taxa de erro na janela", () => {
    resetTrafficForTests();
    const now = 10_000;
    for (let i = 0; i < 19; i += 1) recordApiCall(100, false, now);
    recordApiCall(900, true, now);
    const snap = trafficSnapshot(now);
    expect(snap?.samples).toBe(20);
    expect(snap?.errorRatio).toBeCloseTo(0.05);
    expect(snap?.p95Ms).toBe(100);
    expect(snap?.p99Ms).toBe(900);
    expect(snap?.rps).toBeCloseTo(20 / 60);
  });
});
