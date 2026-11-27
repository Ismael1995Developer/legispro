/**
 * Fase 2.1 (docs/reliability/TESTING.md) — testes da própria trava dos
 * testes de integração.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  BLOCKED_DATABASE_URL,
  assertConnectedTestDatabase,
  checkTestDatabaseUrl,
  isSafeTestDatabase,
  testDatabaseEnv,
} from "./database-guard";

const url = (host: string, db: string) =>
  `postgresql://u:p@${host}:5434/${db}?schema=public`;

describe("checkTestDatabaseUrl — só banco local _test/_ci", () => {
  it.each([
    ["localhost", "legispro_test"],
    ["127.0.0.1", "legispro_ci"],
    ["[::1]", "outro_nome_test"],
  ])("aceita %s/%s", (host, db) => {
    expect(checkTestDatabaseUrl(url(host, db), "test")).toMatchObject({
      ok: true,
      database: db,
    });
  });

  it.each([
    ["banco de dev", url("localhost", "legispro_dev"), /desenvolvimento/],
    [
      "banco paralelo antigo",
      url("localhost", "legispro_paralelo"),
      /_test nem _ci/,
    ],
    ["nome de produção", url("localhost", "legispro"), /produção/],
    ["nome com prod", url("localhost", "legispro_prod_test"), /produção/],
    ["host remoto", url("10.0.0.5", "legispro_test"), /não é local/],
    [
      "host do compose de produção",
      url("legispro_postgres", "legispro_test"),
      /não é local/,
    ],
    ["outro protocolo", "mysql://u:p@localhost/legispro_test", /PostgreSQL/],
    ["URL inválida", "não é url", /inválida/],
    ["vazia", "", /não definida/],
  ])("recusa %s", (_label, candidate, reason) => {
    const result = checkTestDatabaseUrl(candidate, "test");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(reason);
  });

  it("recusa qualquer banco com NODE_ENV=production", () => {
    expect(
      checkTestDatabaseUrl(url("localhost", "legispro_test"), "production"),
    ).toMatchObject({ ok: false, reason: "NODE_ENV=production" });
  });
});

describe("testDatabaseEnv — nunca cai para DATABASE_URL", () => {
  it("sem TEST_DATABASE_URL, bloqueia os dois, mesmo com DATABASE_URL de dev no ambiente", () => {
    const env = {
      DATABASE_URL: url("localhost", "legispro_dev"),
      NODE_ENV: "test",
    };
    expect(testDatabaseEnv(env)).toEqual({
      DATABASE_URL: BLOCKED_DATABASE_URL,
      TEST_DATABASE_URL: "",
    });
  });

  it("TEST_DATABASE_URL inválida também bloqueia (não usa a de dev)", () => {
    expect(
      testDatabaseEnv({
        TEST_DATABASE_URL: url("localhost", "legispro_dev"),
        NODE_ENV: "test",
      }),
    ).toEqual({ DATABASE_URL: BLOCKED_DATABASE_URL, TEST_DATABASE_URL: "" });
  });

  it("TEST_DATABASE_URL válida vira a DATABASE_URL dos testes", () => {
    const test = url("localhost", "legispro_test");
    expect(
      testDatabaseEnv({ TEST_DATABASE_URL: test, NODE_ENV: "test" }),
    ).toEqual({ DATABASE_URL: test, TEST_DATABASE_URL: test });
  });

  it("a URL bloqueada não é aceita como banco de teste", () => {
    expect(checkTestDatabaseUrl(BLOCKED_DATABASE_URL, "test").ok).toBe(false);
  });
});

describe("isSafeTestDatabase — só a TEST_DATABASE_URL aprovada desta execução", () => {
  const original = process.env.TEST_DATABASE_URL;
  afterEach(() => {
    process.env.TEST_DATABASE_URL = original;
  });

  it("aceita a URL aprovada e recusa qualquer outra, mesmo válida", () => {
    const approved = url("localhost", "legispro_test");
    process.env.TEST_DATABASE_URL = approved;
    expect(isSafeTestDatabase(approved, "test")).toBe(true);
    expect(isSafeTestDatabase(url("localhost", "outro_test"), "test")).toBe(
      false,
    );
  });

  it("aceita a mesma URL com parâmetros extras (application_name do prisma.ts)", () => {
    const approved = url("localhost", "legispro_test");
    process.env.TEST_DATABASE_URL = approved;
    expect(
      isSafeTestDatabase(`${approved}&application_name=legispro`, "test"),
    ).toBe(true);
    // ...mas não outro banco, outra porta ou outro usuário no mesmo host.
    expect(
      isSafeTestDatabase(
        approved.replace("legispro_test", "legispro_dev"),
        "test",
      ),
    ).toBe(false);
    expect(isSafeTestDatabase(approved.replace(":5434", ":5435"), "test")).toBe(
      false,
    );
    expect(
      isSafeTestDatabase(approved.replace("//u:", "//outro:"), "test"),
    ).toBe(false);
  });

  it("sem TEST_DATABASE_URL aprovada, nada é seguro (nem banco de dev)", () => {
    process.env.TEST_DATABASE_URL = "";
    expect(isSafeTestDatabase(url("localhost", "legispro_dev"), "test")).toBe(
      false,
    );
    expect(isSafeTestDatabase(url("localhost", "legispro_test"), "test")).toBe(
      false,
    );
  });
});

describe("assertConnectedTestDatabase — confere o banco de verdade", () => {
  const expected = {
    ok: true as const,
    url: url("localhost", "legispro_test"),
    database: "legispro_test",
  };

  it("passa quando o banco conectado é o configurado", () => {
    expect(() =>
      assertConnectedTestDatabase(expected, "legispro_test"),
    ).not.toThrow();
  });

  it("falha quando a conexão cai em outro banco (alias, túnel, pooler)", () => {
    expect(() => assertConnectedTestDatabase(expected, "legispro_dev")).toThrow(
      /difere/,
    );
    expect(() => assertConnectedTestDatabase(expected, "legispro")).toThrow(
      /difere/,
    );
  });
});

describe("ambiente desta execução (vitest-setup.ts aplicado)", () => {
  it("DATABASE_URL nunca é o banco de dev do .env", () => {
    expect(process.env.DATABASE_URL ?? "").not.toMatch(/_dev(\?|$)/);
  });
});
