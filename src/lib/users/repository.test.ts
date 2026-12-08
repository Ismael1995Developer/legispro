import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth";

const user = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));
const role = vi.hoisted(() => ({ findFirst: vi.fn() }));
const post = vi.hoisted(() => ({ count: vi.fn(), updateMany: vi.fn() }));
const leadNote = vi.hoisted(() => ({ count: vi.fn(), updateMany: vi.fn() }));
// Fase 1.2E (MT-4) — `assertUserInTenant` consulta isto antes de qualquer
// operação; por padrão resolve "é membro" para não exigir em cada teste que
// não é o foco (os testes de isolamento por tenant sobrescrevem para null).
const tenantMembership = vi.hoisted(() => ({
  findFirst: vi.fn().mockResolvedValue({ id: "m1" }),
  count: vi.fn().mockResolvedValue(0),
  delete: vi.fn(),
  // PR 1A: gestor removido sai dos vínculos deste escritório.
  updateMany: vi.fn().mockResolvedValue({ count: 0 }),
}));
const tenant = vi.hoisted(() => ({
  findUnique: vi.fn().mockResolvedValue({ entitlements: null }),
}));
// SEC-013 — departamentos do escritório e vínculos atuais do usuário.
const department = vi.hoisted(() => ({ count: vi.fn() }));
const userDepartment = vi.hoisted(() => ({
  findMany: vi.fn().mockResolvedValue([]),
}));
const $executeRaw = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ user, role, post, leadNote, tenantMembership, $executeRaw }),
  ),
);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user,
    role,
    post,
    leadNote,
    tenant,
    tenantMembership,
    department,
    userDepartment,
    $executeRaw,
    $transaction,
  },
}));

const recordAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/audit", () => ({ recordAudit }));

// Hotfix PR 1A: `updateUser` compara a grade enviada com as permissões
// efetivas de hoje. Aqui ninguém tem permissão efetiva.
vi.mock("@/lib/permissions/repository", () => ({
  getEffectivePermissions: vi.fn().mockResolvedValue(new Map()),
  countActiveUsersManagers: vi.fn().mockResolvedValue(1),
}));

/** O que `loadOfficeRbacView` lê do `User` (cadastro visto do escritório). */
const officeView = (over: Record<string, unknown> = {}) => ({
  roleId: null,
  jobRole: null,
  primaryDepartmentId: null,
  primaryDepartment: null,
  managerId: null,
  additionalDepartments: [],
  ...over,
});

import {
  changeOwnPassword,
  createUser,
  deleteUser,
  removeUserFromTenant,
  resetUserPassword,
  revokeUserSessions,
  updateUser,
  UserHasOtherMembershipsError,
  UserRepositoryError,
} from "./repository";

describe("changeOwnPassword — BUG-009 (troca obrigatória de senha) / BUG-022 (audit atômico)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("troca a senha, limpa mustChangePassword, revoga sessões e audita — tudo na mesma $transaction", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });
    user.update.mockResolvedValueOnce({});

    await changeOwnPassword(1, "senha-temporaria-123", "nova-senha-forte-456");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.update).toHaveBeenCalledTimes(1);
    const [{ where, data }] = user.update.mock.calls[0];
    expect(where).toEqual({ id: 1 });
    expect(data.mustChangePassword).toBe(false);
    expect(data.sessionsInvalidatedAt).toBeInstanceOf(Date);
    expect(data.passwordHash).not.toBe(currentHash); // foi re-hasheada
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PASSWORD_CHANGED_SELF" }),
      expect.objectContaining({ user, role, post, leadNote }),
    );
  });

  it("rejeita quando a senha atual informada está errada — nunca troca nem audita", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-errada", "nova-senha-forte-456"),
    ).rejects.toThrow(/[Ss]enha atual incorreta/);
    expect(user.update).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it("rejeita nova senha curta (menos de 8 caracteres) — nunca troca", async () => {
    const currentHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({ passwordHash: currentHash });

    await expect(
      changeOwnPassword(1, "senha-temporaria-123", "curta"),
    ).rejects.toThrow(/8 caracteres/);
    expect(user.update).not.toHaveBeenCalled();
  });

  it("rejeita usuário inexistente", async () => {
    user.findUnique.mockResolvedValueOnce(null);

    await expect(
      changeOwnPassword(999, "qualquer", "nova-senha-forte-456"),
    ).rejects.toThrow(UserRepositoryError);
    expect(user.update).not.toHaveBeenCalled();
  });
});

describe("resetUserPassword / revokeUserSessions — BUG-022 (update + audit atômicos)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resetUserPassword: update e audit na mesma transação", async () => {
    user.update.mockResolvedValueOnce({});
    await resetUserPassword(5, 10, "t1", "ADMIN");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5 } }),
    );
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PASSWORD_RESET", entityId: 5 }),
      expect.objectContaining({ user, role, post, leadNote }),
    );
  });

  it("revokeUserSessions: update e audit na mesma transação", async () => {
    user.update.mockResolvedValueOnce({});
    await revokeUserSessions(5, 10, "t1", "ADMIN");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SESSIONS_REVOKED", entityId: 5 }),
      expect.objectContaining({ user, role, post, leadNote }),
    );
  });
});

describe("isolamento por tenant (MT-4) — TenantAdmin A não administra User B", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resetUserPassword rejeita um id de usuário que não é membro do tenant do admin — nunca troca a senha", async () => {
    tenantMembership.findFirst.mockResolvedValueOnce(null); // não é membro de t1

    await expect(resetUserPassword(5, 10, "t1", "ADMIN")).rejects.toThrow(
      UserRepositoryError,
    );
    expect(tenantMembership.findFirst).toHaveBeenCalledWith({
      where: { userId: 5, tenantId: "t1", active: true },
      select: { id: true },
    });
    expect(user.update).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
  });

  it("revokeUserSessions rejeita um id de usuário de outro tenant — nunca revoga", async () => {
    tenantMembership.findFirst.mockResolvedValueOnce(null);

    await expect(revokeUserSessions(5, 10, "t2", "ADMIN")).rejects.toThrow(
      UserRepositoryError,
    );
    expect(user.update).not.toHaveBeenCalled();
  });

  it("deleteUser rejeita um id de usuário de outro tenant — nunca chega a checar auto-exclusão nem abre transação", async () => {
    tenantMembership.findFirst.mockResolvedValueOnce(null);

    await expect(deleteUser(3, 10, "t2", "ADMIN")).rejects.toThrow(
      UserRepositoryError,
    );
    expect(user.findUnique).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
  });
});

describe("deleteUser — BUG-022 (sem mais audit fantasma antes do delete)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    role.findFirst.mockResolvedValue(null); // não é gestor ativo
    post.count.mockResolvedValue(0);
    leadNote.count.mockResolvedValue(0);
  });

  it("audita DEPOIS do delete, dentro da mesma transação — nunca audit sem o delete ter de fato acontecido", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Fulano",
      email: "fulano@x.com",
      status: "INACTIVE",
      roleId: null,
    });
    user.delete.mockResolvedValueOnce({});

    await deleteUser(3, 10, "t1", "ADMIN");

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(user.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    // A ordem das chamadas prova que o audit foi registrado DEPOIS do
    // delete (dentro do mesmo callback de $transaction) — antes da
    // correção, o audit rodava ANTES até de a transação abrir.
    const deleteOrder = user.delete.mock.invocationCallOrder[0];
    const auditOrder = recordAudit.mock.invocationCallOrder[0];
    expect(auditOrder).toBeGreaterThan(deleteOrder);
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "USER_DELETED",
        changes: expect.objectContaining({
          name: "Fulano",
          email: "fulano@x.com",
        }),
      }),
      expect.objectContaining({ user, role, post, leadNote }),
    );
  });

  it.each(["ACTIVE", "INVITED"])(
    "Feature-049.5B: usuário %s não é excluído — desativar primeiro",
    async (status) => {
      user.findUnique.mockResolvedValueOnce({
        id: 3,
        name: "Fulano",
        email: "fulano@x.com",
        status,
        roleId: null,
      });

      await expect(deleteUser(3, 10, "t1", "ADMIN")).rejects.toMatchObject({
        status: 409,
        message: "Desative o usuário antes de excluir.",
      });
      expect($transaction).not.toHaveBeenCalled();
      expect(user.delete).not.toHaveBeenCalled();
    },
  );

  it("Feature-049.5B: usuário suspenso pode ser excluído", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Fulano",
      email: "fulano@x.com",
      status: "SUSPENDED",
      roleId: null,
    });
    user.delete.mockResolvedValueOnce({});

    await deleteUser(3, 10, "t1", "ADMIN");

    expect(user.delete).toHaveBeenCalledWith({ where: { id: 3 } });
  });

  it("não pode excluir a si mesmo — nem chega a abrir transação", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 10,
      name: "Eu",
      email: "eu@x.com",
      status: "ACTIVE",
      roleId: null,
    });

    await expect(deleteUser(10, 10, "t1", "ADMIN")).rejects.toThrow(
      UserRepositoryError,
    );
    expect($transaction).not.toHaveBeenCalled();
  });
});

describe("Feature-031.1 — users:MANAGE não vira administrador nem mexe em administrador", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMembership.findFirst.mockResolvedValue({ id: "m1" });
  });

  it("resetUserPassword: quem não é ADMIN não reseta a senha de um administrador", async () => {
    user.findUnique.mockResolvedValueOnce({ role: "ADMIN" });

    await expect(
      resetUserPassword(5, 10, "t1", "AUTHOR"),
    ).rejects.toMatchObject({ status: 403 });
    expect(user.update).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
  });

  it("revokeUserSessions: quem não é ADMIN não revoga as sessões de um administrador", async () => {
    user.findUnique.mockResolvedValueOnce({ role: "ADMIN" });

    await expect(
      revokeUserSessions(5, 10, "t1", "LAWYER"),
    ).rejects.toMatchObject({ status: 403 });
    expect(user.update).not.toHaveBeenCalled();
  });

  it("deleteUser: quem não é ADMIN não exclui um administrador", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Titular",
      email: "t@x.com",
      status: "ACTIVE",
      roleId: null,
      role: "ADMIN",
    });

    await expect(deleteUser(3, 10, "t1", "AUTHOR")).rejects.toMatchObject({
      status: 403,
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("createUser: quem não é ADMIN não cria usuário com o cargo Administrador", async () => {
    user.findUnique.mockResolvedValueOnce(null); // e-mail livre
    role.findFirst.mockResolvedValueOnce({ id: 7, name: "Administrador" });

    await expect(
      createUser(
        { email: "novo@x.com", jobRoleId: 7 } as never,
        10,
        "t1",
        "AUTHOR",
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("createUser recusa o usuário além da cota do plano", async () => {
    user.findUnique.mockResolvedValueOnce(null);
    tenant.findUnique.mockResolvedValueOnce({
      entitlements: { modules: ["essencial"], limits: { users: 1 } },
    });
    tenantMembership.count.mockResolvedValueOnce(1);

    await expect(
      createUser(
        {
          name: "Novo",
          email: "novo-cota@x.com",
          status: "ACTIVE",
        } as never,
        10,
        "t1",
        "ADMIN",
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("updateUser: quem não é ADMIN não se promove nem promove outro ao cargo Administrador", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 5,
      email: "gestor@x.com",
      role: "AUTHOR",
      status: "ACTIVE",
      roleId: null,
    });
    role.findFirst.mockResolvedValueOnce({ id: 7, name: "Administrador" });

    await expect(
      updateUser(
        5,
        { email: "gestor@x.com", status: "ACTIVE", jobRoleId: 7 } as never,
        10,
        "AUTHOR",
        "t1",
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("updateUser: quem não é ADMIN não edita um administrador existente", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 5,
      email: "titular@x.com",
      role: "ADMIN",
      status: "ACTIVE",
      roleId: null,
    });

    await expect(
      updateUser(
        5,
        { email: "outro@x.com", status: "ACTIVE" } as never,
        10,
        "AUTHOR",
        "t1",
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect($transaction).not.toHaveBeenCalled();
  });
});

describe("SEC-013 — gestor e departamentos precisam ser do mesmo escritório", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMembership.findFirst.mockResolvedValue({ id: "m1" });
    userDepartment.findMany.mockResolvedValue([]);
  });

  const existingUser = {
    id: 5,
    email: "colega@a.test",
    role: "AUTHOR",
    status: "ACTIVE",
    roleId: null,
    managerId: null,
    primaryDepartmentId: 3,
  };

  it("createUser recusa gestor sem vínculo com o escritório", async () => {
    user.findUnique.mockResolvedValueOnce(null); // e-mail livre
    tenantMembership.findFirst.mockResolvedValueOnce(null); // gestor de fora

    await expect(
      createUser(
        {
          name: "Novo",
          email: "novo@a.test",
          status: "ACTIVE",
          managerId: 99,
          additionalDepartmentIds: [],
        } as never,
        10,
        "tenant-a",
        "ADMIN",
      ),
    ).rejects.toMatchObject({ status: 400, message: "Gestor não encontrado." });
    expect(tenantMembership.findFirst).toHaveBeenCalledWith({
      where: { userId: 99, tenantId: "tenant-a", active: true },
      select: { id: true },
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("createUser recusa departamento de outro escritório", async () => {
    user.findUnique.mockResolvedValueOnce(null);
    department.count.mockResolvedValueOnce(1); // só 1 dos 2 é do escritório

    await expect(
      createUser(
        {
          name: "Novo",
          email: "novo@a.test",
          status: "ACTIVE",
          primaryDepartmentId: 1,
          additionalDepartmentIds: [2],
        } as never,
        10,
        "tenant-a",
        "ADMIN",
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: "Departamento não encontrado.",
    });
    expect(department.count).toHaveBeenCalledWith({
      where: { id: { in: [1, 2] }, tenantId: "tenant-a" },
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("updateUser recusa trocar o gestor por um usuário de outro escritório", async () => {
    user.findUnique.mockResolvedValueOnce(existingUser).mockResolvedValueOnce(
      officeView({
        primaryDepartmentId: 3,
        primaryDepartment: { tenantId: "tenant-a" },
      }),
    );
    tenantMembership.findFirst
      .mockResolvedValueOnce({ id: "m1" }) // o usuário editado é do escritório
      .mockResolvedValueOnce(null); // o gestor novo não é

    await expect(
      updateUser(
        5,
        {
          email: "colega@a.test",
          status: "ACTIVE",
          managerId: 99,
          primaryDepartmentId: 3,
          additionalDepartmentIds: [],
        } as never,
        10,
        "ADMIN",
        "tenant-a",
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect($transaction).not.toHaveBeenCalled();
  });

  it("updateUser não revalida o departamento que o usuário já tem (dado legado)", async () => {
    user.findUnique.mockResolvedValueOnce(existingUser).mockResolvedValueOnce(
      // DB-003: departamento legado, sem escritório.
      officeView({
        primaryDepartmentId: 3,
        primaryDepartment: { tenantId: null },
      }),
    );
    // A transação não é o foco: interrompe logo depois da validação.
    $transaction.mockRejectedValueOnce(new Error("parou depois da validação"));

    await expect(
      updateUser(
        5,
        {
          email: "colega@a.test",
          status: "ACTIVE",
          primaryDepartmentId: 3, // o mesmo de antes
          additionalDepartmentIds: [],
          permissions: [],
        } as never,
        10,
        "ADMIN",
        "tenant-a",
      ),
    ).rejects.toThrow("parou depois da validação");
    expect(department.count).not.toHaveBeenCalled();
  });
});

describe("multi-tenant — exclusão global vs vínculo do escritório", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMembership.findFirst.mockResolvedValue({ id: "m1", role: "member" });
    tenantMembership.count.mockResolvedValue(0);
    role.findFirst.mockResolvedValue(null);
    post.count.mockResolvedValue(0);
    leadNote.count.mockResolvedValue(0);
  });

  it("deleteUser recusa exclusão física quando ainda há membership ativo em outro escritório", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Compartilhado",
      email: "c@x.com",
      status: "INACTIVE",
      roleId: null,
      role: "AUTHOR",
    });
    tenantMembership.count.mockResolvedValueOnce(1);

    await expect(deleteUser(3, 10, "t1", "ADMIN")).rejects.toBeInstanceOf(
      UserHasOtherMembershipsError,
    );
    expect(user.delete).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
  });

  it("deleteUser revalida outros vínculos DENTRO da transação (corrida)", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Compartilhado",
      email: "c@x.com",
      status: "INACTIVE",
      roleId: null,
      role: "AUTHOR",
    });
    // Fora da tx: nenhum outro. Dentro da tx: apareceu outro escritório.
    tenantMembership.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await expect(deleteUser(3, 10, "t1", "ADMIN")).rejects.toBeInstanceOf(
      UserHasOtherMembershipsError,
    );
    expect(user.delete).not.toHaveBeenCalled();
  });

  it("deleteUser transfere LeadNote só do escritório atual e Post na exclusão global", async () => {
    user.findUnique
      .mockResolvedValueOnce({
        id: 3,
        name: "Fulano",
        email: "fulano@x.com",
        status: "INACTIVE",
        roleId: null,
        role: "AUTHOR",
      })
      .mockResolvedValueOnce({ id: 7, status: "ACTIVE" });
    post.count.mockResolvedValueOnce(2);
    leadNote.count.mockResolvedValueOnce(1);
    user.delete.mockResolvedValueOnce({});

    await deleteUser(3, 10, "t1", "ADMIN", 7);

    expect(post.updateMany).toHaveBeenCalledWith({
      where: { authorId: 3 },
      data: { authorId: 7 },
    });
    expect(leadNote.updateMany).toHaveBeenCalledWith({
      where: { authorId: 3, lead: { tenantId: "t1" } },
      data: { authorId: 7 },
    });
  });

  it("removeUserFromTenant apaga só o membership deste escritório", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Compartilhado",
      email: "c@x.com",
      status: "ACTIVE",
      roleId: null,
      role: "AUTHOR",
    });
    tenantMembership.findFirst
      .mockResolvedValueOnce({ id: "m-assert" }) // assertUserInTenant
      .mockResolvedValueOnce({ id: "m-t1", role: "member" }) // membership
      .mockResolvedValueOnce({ id: "m-t1" }); // stillHere na tx
    tenantMembership.delete.mockResolvedValueOnce({});

    await removeUserFromTenant(3, 10, "t1", "ADMIN");

    expect(tenantMembership.delete).toHaveBeenCalledWith({
      where: { id: "m-t1" },
    });
    // PR 1A: só os vínculos DESTE escritório perdem a pessoa como gestor.
    expect(tenantMembership.updateMany).toHaveBeenCalledWith({
      where: { tenantId: "t1", managerUserId: 3 },
      data: { managerUserId: null },
    });
    expect(user.delete).not.toHaveBeenCalled();
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "USER_MEMBERSHIP_REMOVED" }),
      expect.anything(),
    );
  });

  it("removeUserFromTenant recusa remover o único owner do escritório", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Titular",
      email: "t@x.com",
      status: "ACTIVE",
      roleId: null,
      role: "ADMIN",
    });
    tenantMembership.findFirst
      .mockResolvedValueOnce({ id: "m-assert" })
      .mockResolvedValueOnce({ id: "m-owner", role: "owner" });
    tenantMembership.count.mockResolvedValueOnce(0); // outros owners

    await expect(
      removeUserFromTenant(3, 10, "t1", "ADMIN"),
    ).rejects.toMatchObject({ status: 400 });
    expect(tenantMembership.delete).not.toHaveBeenCalled();
  });

  it("updateUser não altera status global quando há membership em outro escritório", async () => {
    user.findUnique
      .mockResolvedValueOnce({
        id: 5,
        email: "colega@a.test",
        status: "ACTIVE",
        role: "AUTHOR",
        roleId: null,
        managerId: null,
        primaryDepartmentId: null,
        bookable: false,
      })
      .mockResolvedValueOnce(officeView());
    tenantMembership.count.mockResolvedValueOnce(1);

    await expect(
      updateUser(
        5,
        {
          email: "colega@a.test",
          status: "INACTIVE",
          additionalDepartmentIds: [],
          password: "",
          permissions: [],
        } as never,
        10,
        "ADMIN",
        "t1",
      ),
    ).rejects.toBeInstanceOf(UserHasOtherMembershipsError);
    expect($transaction).not.toHaveBeenCalled();
  });
});
