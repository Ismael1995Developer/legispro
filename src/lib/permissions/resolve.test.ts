import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  permission: {
    findMany: vi.fn(),
    createMany: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { isValidPermissionPair, resolvePermissionIds } from "./resolve";

describe("isValidPermissionPair — só o vocabulário do catálogo", () => {
  it("aceita par existente no catálogo", () => {
    expect(isValidPermissionPair("clients", "VIEW")).toBe(true);
  });

  it("rejeita recurso inexistente", () => {
    expect(isValidPermissionPair("nao_existe", "VIEW")).toBe(false);
  });

  it("rejeita ação que aquele recurso não declara (dashboard só tem VIEW)", () => {
    expect(isValidPermissionPair("dashboard", "DELETE")).toBe(false);
  });
});

describe("resolvePermissionIds — cria o que falta no banco (bug do 'não salva')", () => {
  beforeEach(() => {
    // `reset`, não `clear`: `clearAllMocks` não esvazia a fila de
    // `mockResolvedValueOnce`, então um mock não consumido por um teste
    // vazava para o seguinte e mascarava o resultado.
    vi.resetAllMocks();
  });

  it("quando todos já existem, devolve o mapa sem criar nada", async () => {
    prismaMock.permission.findMany.mockResolvedValueOnce([
      { id: 1, resource: "clients", action: "VIEW" },
    ]);
    const result = await resolvePermissionIds([
      { resource: "clients", action: "VIEW" },
    ]);
    expect(result.get("clients:VIEW")).toBe(1);
    expect(prismaMock.permission.createMany).not.toHaveBeenCalled();
  });

  it("CRIA a permissão ausente em vez de descartá-la em silêncio — o nó do bug", async () => {
    // 1ª busca: banco só tem clients:VIEW; finance:VIEW não existe (seed
    // desatualizado). Antes desta correção, finance:VIEW era descartado.
    prismaMock.permission.findMany.mockResolvedValueOnce([
      { id: 1, resource: "clients", action: "VIEW" },
    ]);
    prismaMock.permission.createMany.mockResolvedValueOnce({ count: 1 });
    // 2ª busca: relê o que acabou de criar.
    prismaMock.permission.findMany.mockResolvedValueOnce([
      { id: 99, resource: "finance", action: "VIEW" },
    ]);

    const result = await resolvePermissionIds([
      { resource: "clients", action: "VIEW" },
      { resource: "finance", action: "VIEW" },
    ]);

    expect(prismaMock.permission.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(result.get("clients:VIEW")).toBe(1);
    expect(result.get("finance:VIEW")).toBe(99);
  });

  it("não cria pares fora do catálogo — payload inválido continua descartado", async () => {
    const result = await resolvePermissionIds([
      { resource: "nao_existe", action: "VIEW" },
      { resource: "dashboard", action: "DELETE" },
    ]);
    expect(result.size).toBe(0);
    expect(prismaMock.permission.createMany).not.toHaveBeenCalled();
    expect(prismaMock.permission.findMany).not.toHaveBeenCalled();
  });

  it("deduplica pares repetidos antes de criar (a matriz pode repetir)", async () => {
    prismaMock.permission.findMany.mockResolvedValueOnce([]);
    prismaMock.permission.createMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.permission.findMany.mockResolvedValueOnce([
      { id: 5, resource: "finance", action: "VIEW" },
    ]);

    await resolvePermissionIds([
      { resource: "finance", action: "VIEW" },
      { resource: "finance", action: "VIEW" },
    ]);

    const call = prismaMock.permission.createMany.mock.calls[0][0] as {
      data: unknown[];
    };
    expect(call.data).toHaveLength(1);
  });

  it("lista vazia não toca no banco", async () => {
    const result = await resolvePermissionIds([]);
    expect(result.size).toBe(0);
    expect(prismaMock.permission.findMany).not.toHaveBeenCalled();
  });

  it("cobre TODO o catálogo real — 'selecionar todas' não pode perder nenhuma", async () => {
    const { allPermissionPairs } = await import("./catalog");
    const pairs = allPermissionPairs();
    prismaMock.permission.findMany.mockResolvedValueOnce([]);
    prismaMock.permission.createMany.mockResolvedValueOnce({
      count: pairs.length,
    });
    prismaMock.permission.findMany.mockResolvedValueOnce(
      pairs.map((p, i) => ({ id: i + 1, ...p })),
    );

    const result = await resolvePermissionIds(pairs);
    expect(result.size).toBe(pairs.length);
  });
});
