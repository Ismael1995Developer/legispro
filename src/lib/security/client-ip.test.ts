/**
 * SEC-004 — IP do cliente: contrato explícito com o proxy, validação e
 * resistência a spoofing / contorno do limite por IP.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  UNKNOWN_CLIENT_IP,
  getClientIp,
  normalizeIp,
  parseTrustedProxy,
  ipv6Prefix64,
} from "./client-ip";
import {
  isRateLimited,
  rateLimitKeyCountForTests,
  resetRateLimitForTests,
  RATE_LIMIT_MAX_KEYS,
} from "@/lib/rate-limit";

function req(headers: Record<string, string>) {
  const h = new Headers(headers);
  return { headers: { get: (name: string) => h.get(name) } };
}
const ip = (headers: Record<string, string>, mode?: string) =>
  getClientIp(req(headers), { LEGISPRO_TRUSTED_PROXY: mode });

describe("contrato de confiança (LEGISPRO_TRUSTED_PROXY)", () => {
  it("sem contrato, NENHUM cabeçalho é confiável → unknown", () => {
    const all = {
      "x-forwarded-for": "203.0.113.9",
      "x-real-ip": "203.0.113.9",
      "cf-connecting-ip": "203.0.113.9",
    };
    expect(ip(all, undefined)).toBe(UNKNOWN_CLIENT_IP);
    expect(ip(all, "")).toBe(UNKNOWN_CLIENT_IP);
    expect(ip(all, "qualquer-coisa")).toBe(UNKNOWN_CLIENT_IP);
  });

  it("valores desconhecidos ou fora da faixa caem para none", () => {
    expect(parseTrustedProxy("xff:0")).toEqual({ kind: "none" });
    expect(parseTrustedProxy("xff:99")).toEqual({ kind: "none" });
    expect(parseTrustedProxy("XFF:2")).toEqual({ kind: "xff", hops: 2 });
  });

  it("x-real-ip: ignora X-Forwarded-For e CF-Connecting-IP forjados", () => {
    expect(
      ip(
        {
          "x-forwarded-for": "1.1.1.1",
          "cf-connecting-ip": "2.2.2.2",
          "x-real-ip": "198.51.100.7",
        },
        "x-real-ip",
      ),
    ).toBe("198.51.100.7");
  });

  it("cloudflare: só CF-Connecting-IP", () => {
    expect(
      ip(
        { "cf-connecting-ip": "198.51.100.8", "x-real-ip": "1.1.1.1" },
        "cloudflare",
      ),
    ).toBe("198.51.100.8");
    expect(ip({ "x-real-ip": "1.1.1.1" }, "cloudflare")).toBe(
      UNKNOWN_CLIENT_IP,
    );
  });

  it("xff:1 usa a entrada da DIREITA (escrita pelo proxy), nunca a da esquerda", () => {
    // O cliente manda "6.6.6.6"; o proxy anexa o IP real da conexão.
    expect(ip({ "x-forwarded-for": "6.6.6.6, 198.51.100.9" }, "xff:1")).toBe(
      "198.51.100.9",
    );
  });

  it("xff:2 (Cloudflare → NPM → app): penúltima entrada", () => {
    expect(
      ip({ "x-forwarded-for": "6.6.6.6, 198.51.100.10, 172.68.0.1" }, "xff:2"),
    ).toBe("198.51.100.10");
    // Menos saltos que o contrato: não dá para validar → unknown.
    expect(ip({ "x-forwarded-for": "198.51.100.10" }, "xff:2")).toBe(
      UNKNOWN_CLIENT_IP,
    );
  });
});

describe("validação do endereço", () => {
  it.each([
    ["198.51.100.1", "198.51.100.1"],
    ["  198.51.100.1  ", "198.51.100.1"],
    ["2001:DB8::1", "2001:db8::1"],
    ["[2001:db8::1]", "2001:db8::1"],
    ["fe80::1%eth0", "fe80::1"],
    ["::ffff:198.51.100.2", "198.51.100.2"],
  ])("aceita %s → %s", (raw, normalized) => {
    expect(normalizeIp(raw)).toBe(normalized);
  });

  it.each([
    "256.1.1.1",
    "1.2.3",
    "198.51.100.1:443",
    "01.2.3.4 ",
    "1.2.3.4; DROP TABLE",
    "<script>",
    "",
    "unknown",
    "x".repeat(60),
    "2001:db8::g",
  ])("recusa %j", (raw) => {
    expect(normalizeIp(raw)).toBeNull();
  });

  it("cabeçalho longo demais ou com saltos demais → unknown", () => {
    expect(ip({ "x-real-ip": "1".repeat(600) }, "x-real-ip")).toBe(
      UNKNOWN_CLIENT_IP,
    );
    const many = Array.from({ length: 25 }, (_, i) => `198.51.100.${i}`).join(
      ",",
    );
    expect(ip({ "x-forwarded-for": many }, "xff:1")).toBe(UNKNOWN_CLIENT_IP);
  });

  it("IPv6 vira o /64: trocar o fim do endereço não troca de balde", () => {
    expect(ipv6Prefix64("2001:db8:1:2::abcd")).toBe("2001:db8:1:2::/64");
    expect(ip({ "x-real-ip": "2001:db8:1:2:aaaa::1" }, "x-real-ip")).toBe(
      ip({ "x-real-ip": "2001:db8:1:2:ffff::9" }, "x-real-ip"),
    );
    expect(ip({ "x-real-ip": "2001:db8:1:3::1" }, "x-real-ip")).not.toBe(
      ip({ "x-real-ip": "2001:db8:1:2::1" }, "x-real-ip"),
    );
  });
});

describe("contorno do limite por IP (SEC-004)", () => {
  afterEach(() => resetRateLimitForTests());

  /** Simula o limite de login (120 por IP) com um IP forjado por tentativa. */
  function attack(
    mode: string,
    buildHeaders: (i: number) => Record<string, string>,
  ) {
    let blocked = 0;
    for (let i = 0; i < 300; i++) {
      const key = `login:ip:${ip(buildHeaders(i), mode)}`;
      if (isRateLimited(key, 10 * 60_000, 120)) blocked++;
    }
    return blocked;
  }

  it("ANTES (esquerda do XFF) o atacante nunca era bloqueado — reprodução", () => {
    // Reprodução da regra antiga: pegava a entrada mais à esquerda.
    const oldRule = (h: Record<string, string>) =>
      h["x-forwarded-for"].split(",")[0].trim();
    let blocked = 0;
    for (let i = 0; i < 300; i++) {
      const h = {
        "x-forwarded-for": `10.0.${i >> 8}.${i & 255}, 198.51.100.50`,
      };
      if (isRateLimited(`old:${oldRule(h)}`, 10 * 60_000, 120)) blocked++;
    }
    expect(blocked).toBe(0);
  });

  it("xff:1: IP forjado a cada tentativa → mesmo balde → bloqueado depois de 120", () => {
    const blocked = attack("xff:1", (i) => ({
      "x-forwarded-for": `10.0.${i >> 8}.${i & 255}, 198.51.100.50`,
    }));
    expect(blocked).toBe(180);
  });

  it("x-real-ip: X-Forwarded-For forjado não muda nada", () => {
    const blocked = attack("x-real-ip", (i) => ({
      "x-forwarded-for": `10.0.${i >> 8}.${i & 255}`,
      "x-real-ip": "198.51.100.51",
    }));
    expect(blocked).toBe(180);
  });

  it("sem contrato: todos no balde unknown (o limite continua valendo)", () => {
    const blocked = attack("none", (i) => ({
      "x-forwarded-for": `10.0.${i >> 8}.${i & 255}`,
    }));
    expect(blocked).toBe(180);
  });

  it("a memória do limitador tem teto, mesmo com milhares de chaves novas", () => {
    for (let i = 0; i < RATE_LIMIT_MAX_KEYS + 5_000; i++) {
      isRateLimited(`flood:${i}`, 10 * 60_000, 5);
    }
    expect(rateLimitKeyCountForTests()).toBeLessThanOrEqual(
      RATE_LIMIT_MAX_KEYS,
    );
    // São 55 mil chaves: com a suíte inteira em paralelo passa dos 5 s padrão.
  }, 30_000);
});
