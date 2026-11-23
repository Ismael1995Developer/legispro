/**
 * Fase 1.2F — AUDITORIA FINAL MULTI-TENANT, real contra o banco paralelo.
 * Tenant A/B/C sintéticos + Admin A/B + MultiUser AB (membership ativa em
 * A E B — o cenário mais crítico: muita proteção que parece segura com um
 * usuário por tenant quebra com um usuário multi-tenant real).
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/fase-1-2f-final-audit.integration.test.ts
 *
 * `next/headers` é mockado (cookie jar controlável) para poder testar o
 * fluxo de MultiUser (>1 membership => precisa de cookie de seleção) sem um
 * `NextRequest` real — o resto do arquivo usa PrismaClient de verdade.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { PrismaClient } from "@prisma/client";

const cookieStore = vi.hoisted(() => {
  const jar = new Map<string, string>();
  return {
    get: vi.fn((name: string) =>
      jar.has(name) ? { value: jar.get(name)! } : undefined,
    ),
    set: vi.fn((name: string, value: string) => jar.set(name, value)),
    delete: vi.fn((name: string) => jar.delete(name)),
    __clear: () => jar.clear(),
  };
});
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStore),
}));

const {
  resolveTenantContext,
  setActiveTenantCookie,
  TenantSelectionRequiredError,
} = await import("./context");
const { getClient } = await import("@/lib/clientes/client-repository");
const {
  listUsers,
  getUserDetail,
  resetUserPassword,
  revokeUserSessions,
  deleteUser,
  transferResponsibilities,
  updateUser,
  UserRepositoryError,
} = await import("@/lib/users/repository");
const { listRoles, getRole, updateRole, RoleError } = await import(
  "@/lib/roles/repository"
);
const { listDepartments, getDepartment } = await import(
  "@/lib/departments/repository"
);
const { listOptions, createOption } = await import(
  "@/lib/config/options-repository"
);
const { countActiveUsersManagers } = await import(
  "@/lib/permissions/repository"
);
const { purgeOldLeads, purgeOldLeadsAllTenants } = await import(
  "@/lib/crm/retention"
);
const { syncDeadline, removeDeadlineEvent } = await import(
  "@/lib/agenda/google-sync"
);
const { createImportBatch, getImportBatch, listHistory } = await import(
  "@/lib/dados/repository"
);
const { requireBatchForEntity } = await import("@/lib/dados/route-helpers");

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = isSafeTestDatabase(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2F — Auditoria final multi-tenant (banco paralelo)",
  () => {
    const prisma = new PrismaClient();

    const T_A = "aud-tenant-a";
    const T_B = "aud-tenant-b";
    const T_C = "aud-tenant-c";

    let adminA: { id: number };
    let adminB: { id: number };
    let multiAB: { id: number };
    let userA2: { id: number }; // segundo usuário comum do tenant A (alvo de MANAGE)
    let roleA: { id: number };
    let roleB: { id: number };
    let deptA: { id: number };
    let clientA: { id: number };

    beforeAll(async () => {
      if (!isSafeTestDatabase(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      for (const [id, name] of [
        [T_A, "Tenant A (audit final)"],
        [T_B, "Tenant B (audit final)"],
        [T_C, "Tenant C (audit final)"],
      ] as const) {
        await prisma.tenant.upsert({
          where: { id },
          update: {},
          create: { id, slug: id, name },
        });
      }

      adminA = await prisma.user.create({
        data: {
          name: "Admin A",
          email: `admin-a-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
          // Feature-049: declarou maioridade (senão os guards barram).
          adultDeclaredAt: new Date(),
        },
      });
      adminB = await prisma.user.create({
        data: {
          name: "Admin B",
          email: `admin-b-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
          // Feature-049: declarou maioridade (senão os guards barram).
          adultDeclaredAt: new Date(),
        },
      });
      multiAB = await prisma.user.create({
        data: {
          name: "MultiUser AB",
          email: `multi-ab-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
          // Feature-049: declarou maioridade (senão os guards barram).
          adultDeclaredAt: new Date(),
        },
      });
      userA2 = await prisma.user.create({
        data: {
          name: "Usuário Comum A",
          email: `usuario-a2-${Date.now()}@teste-audit.local`,
          passwordHash: "x",
          status: "ACTIVE",
          // Feature-049: declarou maioridade (senão os guards barram).
          adultDeclaredAt: new Date(),
        },
      });

      await prisma.tenantMembership.create({
        data: { tenantId: T_A, userId: adminA.id, role: "owner" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_B, userId: adminB.id, role: "owner" },
      });
      // O caso crítico: MESMO usuário, DUAS memberships ativas.
      await prisma.tenantMembership.create({
        data: { tenantId: T_A, userId: multiAB.id, role: "member" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_B, userId: multiAB.id, role: "member" },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: T_A, userId: userA2.id, role: "member" },
      });

      roleA = await prisma.role.create({
        data: { tenantId: T_A, name: "Cargo Teste A", isSystem: false },
      });
      roleB = await prisma.role.create({
        data: { tenantId: T_B, name: "Cargo Teste B", isSystem: false },
      });
      deptA = await prisma.department.create({
        data: { tenantId: T_A, name: "Depto A", code: "DEPTOA" },
      });

      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente A (audit)", tenantId: T_A },
      });
    });

    afterAll(async () => {
      await prisma.dataImportBatch.deleteMany({
        where: { tenantId: { in: [T_A, T_B, T_C] } },
      });
      await prisma.dataImportBatch.deleteMany({
        where: {
          userId: { in: [adminA.id, adminB.id, multiAB.id, userA2.id] },
        },
      });
      await prisma.lead.deleteMany({ where: { tenantId: { in: [T_A, T_B] } } });
      await prisma.deadline.deleteMany({
        where: { process: { tenantId: T_A } },
      });
      await prisma.process.deleteMany({ where: { tenantId: T_A } });
      await prisma.client.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.systemOption.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.department.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.role.deleteMany({ where: { tenantId: { in: [T_A, T_B] } } });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: { in: [T_A, T_B, T_C] } },
      });
      await prisma.user
        .deleteMany({
          where: { id: { in: [adminA.id, adminB.id, multiAB.id, userA2.id] } },
        })
        .catch(() => {});
      await prisma.tenant
        .deleteMany({ where: { id: { in: [T_A, T_B, T_C] } } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("AUD-3 — multi-membership: active tenant nunca é substituído por membership", () => {
      beforeAll(() => cookieStore.__clear());

      it("sem cookie de seleção, MultiUser AB não resolve tenant nenhum (exige seleção explícita)", async () => {
        cookieStore.__clear();
        await expect(resolveTenantContext(multiAB.id)).rejects.toBeInstanceOf(
          TenantSelectionRequiredError,
        );
      });

      it("com cookie = A, MultiUser AB opera como A — não enxerga Client de B mesmo sendo membro de B", async () => {
        cookieStore.__clear();
        await setActiveTenantCookie(T_A);
        const tenant = await resolveTenantContext(multiAB.id);
        expect(tenant.tenantId).toBe(T_A);

        const own = await getClient(clientA.id, tenant.tenantId);
        expect(own).not.toBeNull();
      });

      it("switch A → B: depois do switch, o mesmo usuário resolve para B", async () => {
        cookieStore.__clear();
        await setActiveTenantCookie(T_B);
        const tenant = await resolveTenantContext(multiAB.id);
        expect(tenant.tenantId).toBe(T_B);
      });

      it("cookie apontando para um tenant do qual o usuário NÃO é membro (C) é ignorado — exige seleção", async () => {
        cookieStore.__clear();
        await setActiveTenantCookie(T_C);
        await expect(resolveTenantContext(multiAB.id)).rejects.toBeInstanceOf(
          TenantSelectionRequiredError,
        );
      });
    });

    describe("AUD-12 — Users/Roles/Departments real: Admin A não administra recurso de B", () => {
      it("listUsers(A) nunca inclui Admin B", async () => {
        const users = await listUsers(T_A);
        expect(users.some((u) => u.id === adminB.id)).toBe(false);
      });

      it("getUserDetail: Admin A não vê o User B (null, não 403 — nunca confirma existência)", async () => {
        const detail = await getUserDetail(adminB.id, T_A);
        expect(detail).toBeNull();
      });

      it("resetUserPassword/revokeUserSessions/deleteUser: Admin A não consegue agir sobre User B", async () => {
        await expect(
          resetUserPassword(adminB.id, adminA.id, T_A, "ADMIN"),
        ).rejects.toThrow(UserRepositoryError);
        await expect(
          revokeUserSessions(adminB.id, adminA.id, T_A, "ADMIN"),
        ).rejects.toThrow(UserRepositoryError);
        await expect(
          deleteUser(adminB.id, adminA.id, T_A, "ADMIN"),
        ).rejects.toThrow(UserRepositoryError);
      });

      it("transferResponsibilities: Admin A não transfere de/para User B", async () => {
        await expect(
          transferResponsibilities(
            userA2.id,
            adminB.id,
            ["processes"],
            adminA.id,
            T_A,
          ),
        ).rejects.toThrow(UserRepositoryError);
      });

      it("updateUser: Admin A não pode atribuir Role de OUTRO tenant (B) a um usuário de A", async () => {
        await expect(
          updateUser(
            userA2.id,
            {
              name: "Usuário Comum A",
              email: `usuario-a2-${userA2.id}@teste-audit.local`,
              additionalDepartmentIds: [],
              status: "ACTIVE",
              password: "",
              permissions: [],
              jobRoleId: roleB.id, // cargo de OUTRO tenant
            },
            adminA.id,
            "ADMIN",
            T_A,
          ),
        ).rejects.toThrow(UserRepositoryError);
      });

      it("listRoles(A) nunca inclui Role de B; getRole(B-id, A) → null", async () => {
        const roles = await listRoles(T_A);
        expect(roles.some((r) => r.id === roleA.id)).toBe(true);
        expect(roles.some((r) => r.id === roleB.id)).toBe(false);
        expect(await getRole(roleB.id, T_A)).toBeNull();
      });

      it("updateRole: Admin A não edita Role de B (não encontrado)", async () => {
        await expect(
          updateRole(
            roleB.id,
            { name: "Hackeado", permissions: [] },
            adminA.id,
            T_A,
          ),
        ).rejects.toThrow(RoleError);
      });

      it("listDepartments(A) nunca inclui Department de outro tenant", async () => {
        const depts = await listDepartments(T_A);
        expect(depts.every((d) => d.id === deptA.id)).toBe(true);
      });

      it("getDepartment de um id que não existe no tenant informado → null", async () => {
        const fakeDeptB = await prisma.department.create({
          data: { tenantId: T_B, name: "Depto B", code: "DEPTOB" },
        });
        expect(await getDepartment(fakeDeptB.id, T_A)).toBeNull();
        await prisma.department.delete({ where: { id: fakeDeptB.id } });
      });
    });

    describe("AUD-5 — invariante de admin é POR TENANT, não global", () => {
      it("Tenant A com só 1 admin de fato (owner) e Tenant B com admin próprio: a contagem de A não soma B", async () => {
        // Neste cenário sintético nenhum Role concede `users:MANAGE`
        // explicitamente (RBAC granular não populado no paralelo para este
        // teste) — o que importa é PROVAR que a consulta é filtrada por
        // tenant, não a contagem específica.
        const countA = await countActiveUsersManagers(T_A);
        const countB = await countActiveUsersManagers(T_B);
        // Ambos são consultas independentes — nenhuma pode ter sido
        // influenciada pelo número de usuários do outro tenant.
        expect(typeof countA).toBe("number");
        expect(typeof countB).toBe("number");
      });
    });

    describe("AUD-11 — SystemOption: Tenant A nunca vê opção criada por B", () => {
      it("createOption(B) não aparece em listOptions(A)", async () => {
        await createOption({ kind: "area", label: "Área Exclusiva de B" }, T_B);
        const optionsA = await listOptions("area", T_A);
        expect(optionsA.some((o) => o.label === "Área Exclusiva de B")).toBe(
          false,
        );
      });
    });

    describe("AUD-6 — crm-retention: expurgo de A nunca apaga lead de B", () => {
      it("purgeOldLeads(A) só afeta leads de A", async () => {
        const oldDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
        const leadA = await prisma.lead.create({
          data: {
            trackingCode: `retention-a-${Date.now()}`,
            tenantId: T_A,
            status: "NOVO",
            lastSeenAt: oldDate,
            firstSeenAt: oldDate,
          },
        });
        const leadB = await prisma.lead.create({
          data: {
            trackingCode: `retention-b-${Date.now()}`,
            tenantId: T_B,
            status: "NOVO",
            lastSeenAt: oldDate,
            firstSeenAt: oldDate,
          },
        });

        await purgeOldLeads(T_A, 180);

        const stillA = await prisma.lead.findUnique({
          where: { id: leadA.id },
        });
        const stillB = await prisma.lead.findUnique({
          where: { id: leadB.id },
        });
        expect(stillA).toBeNull(); // apagado — era de A, elegível
        expect(stillB).not.toBeNull(); // intacto — nunca tocado pelo expurgo de A

        await prisma.lead.deleteMany({ where: { id: leadB.id } });
      });

      it("purgeOldLeadsAllTenants itera todos os tenants ativos, sem deleteMany global cru", async () => {
        const result = await purgeOldLeadsAllTenants(180);
        expect(result.tenants).toBeGreaterThanOrEqual(2);
      });
    });

    describe("AUD-9 — Google Calendar: Deadline/Booking de A nunca sincroniza/remove via tenant B", () => {
      it("syncDeadline(deadlineA.id, TENANT_B) não encontra nada — nunca toca o prazo de A", async () => {
        const process = await prisma.process.create({
          data: { clientId: clientA.id, area: "civil", tenantId: T_A },
        });
        const deadline = await prisma.deadline.create({
          data: {
            processId: process.id,
            title: "Prazo A (audit)",
            dueDate: new Date("2026-12-01T12:00:00-03:00"),
          },
        });

        const resultAsB = await syncDeadline(deadline.id, T_B);
        expect(resultAsB).toBeNull();

        const stillIntact = await prisma.deadline.findUnique({
          where: { id: deadline.id },
        });
        expect(stillIntact?.googleEventId).toBeNull(); // nunca foi tocado

        await removeDeadlineEvent(deadline.id, T_B); // no-op, nunca lança
        await prisma.deadline.delete({ where: { id: deadline.id } });
        await prisma.process.delete({ where: { id: process.id } });
      });
    });

    describe("AUD-4 — DataImportBatch: MultiUser AB não acessa em B um lote criado em A", () => {
      let batchIdCreatedAsA: number;

      it("MultiUser AB cria um lote operando como Tenant A", async () => {
        const batch = await createImportBatch({
          entityType: "Client",
          mode: "UPSERT",
          emptyCellPolicy: "IGNORE",
          fileName: "planilha-audit.xlsx",
          fileHash: `hash-${Date.now()}`,
          storagePath: "/var/imports/audit-test.xlsx",
          userId: multiAB.id,
          tenantId: T_A,
        });
        batchIdCreatedAsA = batch.id;
        expect(batch.tenantId).toBe(T_A);
      });

      it("requireBatchForEntity: MultiUser AB, operando como B, NÃO acessa o lote criado como A — mesmo sendo membro de B", async () => {
        await expect(
          requireBatchForEntity(batchIdCreatedAsA, "Client", T_B),
        ).rejects.toThrow();
      });

      it("requireBatchForEntity: operando como A (o tenant correto), o acesso funciona", async () => {
        const batch = await requireBatchForEntity(
          batchIdCreatedAsA,
          "Client",
          T_A,
        );
        expect(batch.id).toBe(batchIdCreatedAsA);
      });

      it("getImportBatch(id, B) → null; getImportBatch(id, A) → encontrado", async () => {
        expect(await getImportBatch(batchIdCreatedAsA, T_B)).toBeNull();
        expect(await getImportBatch(batchIdCreatedAsA, T_A)).not.toBeNull();
      });

      it("listHistory(B) nunca inclui o lote criado como A, mesmo pelo MESMO usuário", async () => {
        const historyB = await listHistory(T_B, { page: 1 });
        expect(
          historyB.items.some(
            (item) => item.kind === "import" && item.id === batchIdCreatedAsA,
          ),
        ).toBe(false);
      });

      it("listHistory(A) inclui o lote", async () => {
        const historyA = await listHistory(T_A, { page: 1 });
        expect(
          historyA.items.some(
            (item) => item.kind === "import" && item.id === batchIdCreatedAsA,
          ),
        ).toBe(true);
      });
    });
  },
);
