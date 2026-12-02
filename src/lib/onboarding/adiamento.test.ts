/**
 * Etapa 2 (C) — "continuar depois" sem reapresentar pop-ups e orientação de
 * monitoramento contratado sem OAB.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AVISO_MONITORAMENTO_DIAS,
  MONITORAMENTO_AVISO_KEY,
  ONBOARDING_ADIADO_KEY,
  chaveAdiamento,
  estaAdiado,
  limparAdiado,
  marcarAdiado,
  precisaConfigurarMonitoramento,
} from "./adiamento";
import { ONBOARDING_STEPS } from "@/components/painel/EscritorioInicial";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const DAY = 24 * 60 * 60 * 1000;

describe("adiar a configuração inicial", () => {
  it("adiado fica adiado até ser limpo (não reabre sozinho)", () => {
    const storage = memoryStorage();
    expect(estaAdiado(ONBOARDING_ADIADO_KEY, { storage })).toBe(false);
    marcarAdiado(ONBOARDING_ADIADO_KEY, new Date("2026-11-01"), storage);
    expect(
      estaAdiado(ONBOARDING_ADIADO_KEY, {
        storage,
        now: new Date("2027-06-01"),
      }),
    ).toBe(true);
    limparAdiado(ONBOARDING_ADIADO_KEY, storage);
    expect(estaAdiado(ONBOARDING_ADIADO_KEY, { storage })).toBe(false);
  });

  it("aviso de monitoramento volta depois do prazo", () => {
    const storage = memoryStorage();
    const t0 = new Date("2026-11-01T12:00:00Z");
    marcarAdiado(MONITORAMENTO_AVISO_KEY, t0, storage);
    const at = (days: number) =>
      estaAdiado(MONITORAMENTO_AVISO_KEY, {
        storage,
        dias: AVISO_MONITORAMENTO_DIAS,
        now: new Date(t0.getTime() + days * DAY),
      });
    expect(at(1)).toBe(true);
    expect(at(AVISO_MONITORAMENTO_DIAS - 0.1)).toBe(true);
    expect(at(AVISO_MONITORAMENTO_DIAS + 0.1)).toBe(false);
  });

  it("sem armazenamento ou valor inválido: nunca trava o fluxo", () => {
    const broken = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
      removeItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(() => marcarAdiado("x", new Date(), broken)).not.toThrow();
    expect(estaAdiado("x", { storage: broken })).toBe(false);
    const storage = memoryStorage();
    storage.setItem("x", "não é data");
    expect(estaAdiado("x", { storage })).toBe(false);
    expect(estaAdiado("x", { storage: null })).toBe(false);
  });
});

describe("adiamento por usuário e escritório", () => {
  const ana = { userId: "user-ana", tenantId: "tenant-a" };
  const bia = { userId: "user-bia", tenantId: "tenant-a" };
  const anaOutroEscritorio = { userId: "user-ana", tenantId: "tenant-b" };

  it("o adiamento de uma pessoa não vale para outra no mesmo navegador", () => {
    const storage = memoryStorage();
    marcarAdiado(
      chaveAdiamento(ONBOARDING_ADIADO_KEY, ana),
      new Date(),
      storage,
    );
    marcarAdiado(
      chaveAdiamento(MONITORAMENTO_AVISO_KEY, ana),
      new Date(),
      storage,
    );
    expect(
      estaAdiado(chaveAdiamento(ONBOARDING_ADIADO_KEY, ana), { storage }),
    ).toBe(true);
    expect(
      estaAdiado(chaveAdiamento(ONBOARDING_ADIADO_KEY, bia), { storage }),
    ).toBe(false);
    expect(
      estaAdiado(chaveAdiamento(MONITORAMENTO_AVISO_KEY, bia), {
        storage,
        dias: AVISO_MONITORAMENTO_DIAS,
      }),
    ).toBe(false);
  });

  it("o adiamento num escritório não vale em outro", () => {
    const storage = memoryStorage();
    marcarAdiado(
      chaveAdiamento(ONBOARDING_ADIADO_KEY, ana),
      new Date(),
      storage,
    );
    expect(
      estaAdiado(chaveAdiamento(ONBOARDING_ADIADO_KEY, anaOutroEscritorio), {
        storage,
      }),
    ).toBe(false);
    limparAdiado(
      chaveAdiamento(ONBOARDING_ADIADO_KEY, anaOutroEscritorio),
      storage,
    );
    expect(
      estaAdiado(chaveAdiamento(ONBOARDING_ADIADO_KEY, ana), { storage }),
    ).toBe(true);
  });

  it("a chave antiga, sem escopo, não esconde o aviso de ninguém", () => {
    const storage = memoryStorage();
    storage.setItem(ONBOARDING_ADIADO_KEY, new Date().toISOString());
    expect(
      estaAdiado(chaveAdiamento(ONBOARDING_ADIADO_KEY, ana), { storage }),
    ).toBe(false);
  });

  it("sem usuário ou escritório resolvido: não grava e nada fica adiado", () => {
    const storage = memoryStorage();
    for (const escopo of [
      null,
      undefined,
      { userId: "", tenantId: "tenant-a" },
      { userId: "user-ana", tenantId: "" },
    ]) {
      const chave = chaveAdiamento(ONBOARDING_ADIADO_KEY, escopo);
      expect(chave).toBeNull();
      marcarAdiado(chave, new Date(), storage);
      expect(estaAdiado(chave, { storage })).toBe(false);
    }
    expect(storage.getItem(ONBOARDING_ADIADO_KEY)).toBeNull();
  });
});

describe("orientação de monitoramento", () => {
  it("só para monitoramento contratado e sem OAB nele", () => {
    expect(
      precisaConfigurarMonitoramento({ entitled: true, oabsInUse: 0 }),
    ).toBe(true);
    expect(
      precisaConfigurarMonitoramento({ entitled: true, oabsInUse: 1 }),
    ).toBe(false);
    expect(
      precisaConfigurarMonitoramento({ entitled: false, oabsInUse: 0 }),
    ).toBe(false);
    expect(precisaConfigurarMonitoramento(null)).toBe(false);
  });

  it("o aviso só lê o plano: nunca envia nada que mude limite ou cobrança", () => {
    const source = readFileSync(
      path.resolve(
        __dirname,
        "../../components/painel/onboarding/MonitoramentoPendenteAviso.tsx",
      ),
      "utf8",
    );
    expect(source).not.toMatch(/method:\s*["'](POST|PUT|PATCH|DELETE)/);
    expect(source).toContain("Configurar monitoramento");
  });
});

describe("passo a passo da configuração inicial", () => {
  it("três etapas nomeadas no indicador de progresso", () => {
    expect(ONBOARDING_STEPS.map((s) => s.label)).toEqual([
      "Áreas de atuação",
      "Formas de pagamento",
      "OAB e monitoramento",
    ]);
  });

  it("tem saída 'Continuar depois' e não usa <header>/<footer>", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../../components/painel/EscritorioInicial.tsx"),
      "utf8",
    );
    expect(source).toContain("Continuar depois");
    expect(source).toContain('role="progressbar"');
    expect(source).not.toMatch(/<(header|footer)[\s>]/);
  });
});
