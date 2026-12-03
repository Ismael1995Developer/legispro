import { describe, expect, it } from "vitest";
import {
  isStaleSync,
  parseSyncedAt,
  sameEntitlements,
  storedSyncAt,
} from "./bridge-sync";

const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

describe("A5.6 — ordenação e idempotência da ponte (puro)", () => {
  it("syncedAt inválido, vazio ou do futuro distante é ignorado", () => {
    expect(parseSyncedAt(undefined)).toBeNull();
    expect(parseSyncedAt("ontem")).toBeNull();
    expect(parseSyncedAt(123)).toBeNull();
    expect(parseSyncedAt(iso(60 * 60_000))).toBeNull();
    expect(parseSyncedAt(iso(-1000))).toBeInstanceOf(Date);
  });

  it("envio mais antigo que o gravado é atrasado; igual ou mais novo vale", () => {
    const stored = { modules: ["essencial"], sync: { at: iso(-10_000) } };
    expect(isStaleSync(stored, parseSyncedAt(iso(-20_000)))).toBe(true);
    expect(isStaleSync(stored, parseSyncedAt(stored.sync.at))).toBe(false);
    expect(isStaleSync(stored, parseSyncedAt(iso(-1_000)))).toBe(false);
  });

  it("ponte antiga (sem syncedAt) nunca é considerada atrasada", () => {
    expect(isStaleSync({ sync: { at: iso(-1000) } }, null)).toBe(false);
    expect(isStaleSync(null, parseSyncedAt(iso(-1000)))).toBe(false);
    expect(storedSyncAt({ modules: [] })).toBeNull();
  });

  it("igualdade ignora a ordem dos módulos e ignora o carimbo", () => {
    expect(
      sameEntitlements(
        { modules: ["b", "a"], limits: { users: 1, storageGb: 2 } },
        {
          modules: ["a", "b"],
          limits: { storageGb: 2, users: 1 },
          sync: { at: iso(-1) },
        },
      ),
    ).toBe(true);
    expect(
      sameEntitlements(
        { modules: ["a"], limits: { users: 1 } },
        { modules: ["a"], limits: { users: 2 } },
      ),
    ).toBe(false);
  });
});
