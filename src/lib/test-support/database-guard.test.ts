import { describe, expect, it } from "vitest";
import { isSafeTestDatabase } from "./database-guard";

const url = (host: string, db: string) =>
  `postgresql://legispro:senha@${host}:5435/${db}?schema=public`;

describe("isSafeTestDatabase (Feature-031.6)", () => {
  it("aceita o banco local de desenvolvimento, de teste e o paralelo", () => {
    expect(isSafeTestDatabase(url("localhost", "legispro_dev"), "test")).toBe(
      true,
    );
    expect(isSafeTestDatabase(url("127.0.0.1", "legispro_test"), "test")).toBe(
      true,
    );
    expect(
      isSafeTestDatabase(url("localhost", "legispro_paralelo"), "test"),
    ).toBe(true);
  });

  it("recusa a URL de PRODUÇÃO por túnel SSH (host local, banco `legispro`) — a regex antiga a aceitava", () => {
    const prodViaTunnel = url("localhost", "legispro");
    expect(/legispro|paralelo/i.test(prodViaTunnel)).toBe(true); // o que passava
    expect(isSafeTestDatabase(prodViaTunnel, "test")).toBe(false);
  });

  it("recusa host remoto, mesmo com nome de banco de teste", () => {
    expect(
      isSafeTestDatabase(url("legispro_postgres", "legispro_test"), "test"),
    ).toBe(false);
    expect(
      isSafeTestDatabase(url("10.0.0.5", "legispro_paralelo"), "test"),
    ).toBe(false);
  });

  it("recusa com NODE_ENV=production e URL vazia ou inválida", () => {
    expect(
      isSafeTestDatabase(url("localhost", "legispro_dev"), "production"),
    ).toBe(false);
    expect(isSafeTestDatabase("", "test")).toBe(false);
    expect(isSafeTestDatabase("isso-nao-e-url", "test")).toBe(false);
  });
});
