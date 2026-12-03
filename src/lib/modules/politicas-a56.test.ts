import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { djenOabLimit, planQuota } from "./entitlements";
import {
  isUnregulated,
  legacyEntitlementsClosed,
  legacyEntitlementsPolicy,
} from "./legacy-policy";
import {
  assertActionAllowed,
  assertRequestAllowed,
  commercialModeOf,
  parseCommercialMode,
  readOnlyWriteAllowed,
  TenantReadOnlyError,
} from "./read-only";
import { sameEntitlements } from "./bridge-sync";
import { jsonBytes, utf8Bytes } from "./quotas";

afterEach(() => vi.unstubAllEnvs());

describe("A5.6 — entitlements nulo não é ilimitado (política de regularização)", () => {
  it("padrão `open`: escritório antigo segue sem teto até o impacto ser validado", () => {
    expect(legacyEntitlementsPolicy({})).toBe("open");
    expect(planQuota(null, "users")).toBeNull();
    expect(djenOabLimit(null)).toBe(5);
  });

  it("`closed`: sem plano gravado = cota 0 (nada novo), DJEN só na inclusa", () => {
    vi.stubEnv("LEGISPRO_LEGACY_ENTITLEMENTS", "closed");
    expect(legacyEntitlementsClosed()).toBe(true);
    for (const key of ["users", "activeProcesses", "storageGb"] as const) {
      expect(planQuota(null, key)).toBe(0);
      expect(planQuota(undefined, key)).toBe(0);
    }
    expect(djenOabLimit(null)).toBe(1);
  });

  it("`closed` não mexe em quem tem plano gravado", () => {
    vi.stubEnv("LEGISPRO_LEGACY_ENTITLEMENTS", "closed");
    expect(
      planQuota({ modules: ["essencial"], limits: { users: 3 } }, "users"),
    ).toBe(3);
    expect(djenOabLimit({ modules: [], limits: { djenOabs: 3 } })).toBe(3);
  });

  it("valor desconhecido da variável não liga a política", () => {
    expect(
      legacyEntitlementsPolicy({ LEGISPRO_LEGACY_ENTITLEMENTS: "sim" }),
    ).toBe("open");
    expect(
      legacyEntitlementsPolicy({ LEGISPRO_LEGACY_ENTITLEMENTS: " CLOSED " }),
    ).toBe("closed");
  });

  it("isUnregulated identifica só o JSON ausente", () => {
    expect(isUnregulated(null)).toBe(true);
    expect(isUnregulated(undefined)).toBe(true);
    expect(isUnregulated({ modules: [] })).toBe(false);
  });
});

describe("A5.6 — modo somente leitura centralizado", () => {
  it("lê o modo gravado; ausente ou inválido = normal", () => {
    expect(commercialModeOf({ modules: [], mode: "read_only" })).toBe(
      "read_only",
    );
    expect(commercialModeOf({ modules: [] })).toBe("normal");
    expect(commercialModeOf({ mode: "outro" })).toBe("normal");
    expect(commercialModeOf(null)).toBe("normal");
    expect(parseCommercialMode("read_only")).toBe("read_only");
    expect(parseCommercialMode("xpto")).toBeNull();
  });

  it("camada da ação: consulta e exportação passam; o resto é recusado com código", () => {
    const ro = { readOnly: true };
    expect(() => assertActionAllowed(ro, "VIEW")).not.toThrow();
    expect(() => assertActionAllowed(ro, "EXPORT")).not.toThrow();
    for (const action of ["CREATE", "EDIT", "DELETE", "MANAGE"]) {
      expect(() => assertActionAllowed(ro, action)).toThrow(
        TenantReadOnlyError,
      );
    }
    const err = new TenantReadOnlyError();
    expect(err.status).toBe(403);
    expect(err.payload.code).toBe("TENANT_READ_ONLY");
  });

  it("escritório normal nunca é bloqueado", () => {
    expect(() =>
      assertActionAllowed({ readOnly: false }, "DELETE"),
    ).not.toThrow();
    expect(() =>
      assertRequestAllowed(
        { readOnly: false },
        { mutation: true, pathname: "/api/painel/clientes" },
      ),
    ).not.toThrow();
  });

  it("camada do método HTTP: escrita fora das exceções é recusada", () => {
    const ro = { readOnly: true };
    for (const pathname of [
      "/api/painel/clientes",
      "/api/painel/processos/12",
      "/api/painel/config/escritorio",
      "/api/painel/upload",
      "/api/painel/dados/Client/importar/upload",
      null,
    ]) {
      expect(() =>
        assertRequestAllowed(ro, { mutation: true, pathname }),
      ).toThrow(TenantReadOnlyError);
    }
    expect(() =>
      assertRequestAllowed(ro, {
        mutation: false,
        pathname: "/api/painel/clientes",
      }),
    ).not.toThrow();
  });

  it("exceções justificadas: contratação, conta, suporte, Guia, avisos e exportação", () => {
    for (const p of [
      "/api/painel/plano/extras",
      "/api/painel/perfil/senha",
      "/api/painel/suporte/sugestao",
      "/api/painel/aprendizado/reiniciar",
      "/api/painel/notificacoes",
      "/api/auth/logout",
      "/api/painel/dados/Client/exportar",
      "/api/painel/dados/exportar-completo",
    ]) {
      expect(readOnlyWriteAllowed(p), p).toBe(true);
    }
    // Prefixo parecido não vale: só o caminho exato ou filho.
    expect(readOnlyWriteAllowed("/api/painel/planosecreto")).toBe(false);
    expect(readOnlyWriteAllowed("/api/painel/perfilx")).toBe(false);
  });
});

describe("A5.6 — ponte e armazenamento", () => {
  it("mudar o modo comercial é mudança real (não é idempotente com o normal)", () => {
    const base = { modules: ["essencial"], limits: { users: 1 } };
    expect(sameEntitlements(base, { ...base, mode: "read_only" })).toBe(false);
    expect(sameEntitlements(base, { ...base, mode: "normal" })).toBe(true);
  });

  it("bytes de armazenamento: texto e snapshot JSON em UTF-8", () => {
    expect(utf8Bytes("ação")).toBe(6);
    expect(jsonBytes({ a: "ç" })).toBe(Buffer.byteLength('{"a":"ç"}', "utf8"));
    expect(jsonBytes(undefined)).toBe(4);
  });
});

describe("A5.6 — o middleware roda no Edge", () => {
  it("importa só o arquivo de cabeçalhos, nunca a autenticação (node:crypto quebra o bundle do Edge)", () => {
    const middleware = readFileSync("src/middleware.ts", "utf8");
    expect(middleware).not.toMatch(/from "@\/lib\/auth"/);
    expect(middleware).not.toMatch(/from "@\/lib\/modules\/read-only"/);
    expect(middleware).toMatch(/from "@\/lib\/modules\/read-only-headers"/);
    const headers = readFileSync(
      "src/lib/modules/read-only-headers.ts",
      "utf8",
    );
    expect(headers).not.toMatch(/^import /m);
  });
});
