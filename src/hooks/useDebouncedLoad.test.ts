import { afterEach, describe, expect, it, vi } from "vitest";
import { isAbortError, scheduleLoad } from "./useDebouncedLoad";

afterEach(() => vi.useRealTimers());

describe("scheduleLoad (Feature-046.2)", () => {
  it("espera o tempo antes de carregar", () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => {});
    scheduleLoad(load, 300);
    vi.advanceTimersByTime(299);
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledOnce();
  });

  it("filtro mudou antes do tempo: a carga velha nem começa", () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => {});
    const limpar = scheduleLoad(load, 300);
    vi.advanceTimersByTime(100);
    limpar();
    vi.advanceTimersByTime(1000);
    expect(load).not.toHaveBeenCalled();
  });

  it("carga em andamento é cancelada quando o filtro muda (resposta velha não sobrescreve)", () => {
    vi.useFakeTimers();
    let sinal: AbortSignal | undefined;
    const limpar = scheduleLoad(async (s) => {
      sinal = s;
    }, 300);
    vi.advanceTimersByTime(300);
    expect(sinal?.aborted).toBe(false);
    limpar();
    expect(sinal?.aborted).toBe(true);
  });

  it("cancelamento não vira erro", () => {
    expect(isAbortError(new DOMException("x", "AbortError"))).toBe(true);
    expect(isAbortError(new Error("rede"))).toBe(false);
  });
});
