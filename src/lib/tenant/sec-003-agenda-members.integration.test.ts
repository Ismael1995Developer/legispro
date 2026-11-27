/**
 * SEC-003 / SEC-022 / SEC-013 (docs/reliability/SECURITY.md) — isolamento de
 * USUÁRIOS entre escritórios, contra o banco paralelo, com dois escritórios
 * sintéticos. Cobre o que o mock não prova: a consulta real de membership.
 *
 *   - agenda: responsável/participante de outro escritório é recusado na
 *     criação e na edição;
 *   - lembretes: vínculo ANTIGO com usuário de outro escritório (gravado
 *     antes da correção) não recebe e-mail;
 *   - acordos: responsável de outro escritório é recusado;
 *   - usuários: gestor e departamento de outro escritório são recusados.
 *
 * Mesmo padrão dos irmãos (`mt3-agenda-cross-tenant.integration.test.ts`):
 * `describe.skipIf` fora do banco paralelo; o e-mail é simulado (nunca SMTP).
 *
 *   DATABASE_URL=<url do banco paralelo, ver docker-compose.legispro-paralelo.yml> \
 *     npx vitest run src/lib/tenant/sec-003-agenda-members.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";

const sendMail = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/email/mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email/mailer")>()),
  getMailer: () => ({ transporter: { sendMail }, from: "teste@legispro" }),
}));

const { createAgendaEvent, updateAgendaEvent } = await import(
  "@/lib/agenda/agenda-event-repository"
);
const { sweepDueReminders } = await import("@/lib/agenda/reminder-repository");
const { createAgreement } = await import("@/lib/acordos/repository");
const { createUser } = await import("@/lib/users/repository");
const { UserNotInTenantError } = await import("@/lib/tenant/assert-in-tenant");
const { getAgenda } = await import("@/lib/agenda/repository");
const { getKanbanItems } = await import("@/lib/agenda/kanban-repository");

const dbUrl = process.env.DATABASE_URL ?? "";

describe.skipIf(!isSafeTestDatabase(dbUrl))(
  "SEC-003/022/013 — usuários de outro escritório (banco paralelo)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `sec003-${Date.now()}`;
    const TENANT_A = `test-tenant-a-${suffix}`;
    const TENANT_B = `test-tenant-b-${suffix}`;

    let userA1: { id: number; email: string };
    let userA2: { id: number; email: string };
    let userB: { id: number; email: string };
    let clientA: { id: number };
    let departmentB: { id: number };

    async function makeUser(tag: string, tenantId: string) {
      const user = await prisma.user.create({
        data: {
          name: `Usuário ${tag}`,
          email: `${tag}-${suffix}@example.test`,
          passwordHash: "x",
        },
        select: { id: true, email: true },
      });
      await prisma.tenantMembership.create({
        data: { tenantId, userId: user.id, role: "member", active: true },
      });
      return user;
    }

    beforeAll(async () => {
      if (!isSafeTestDatabase(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }
      for (const id of [TENANT_A, TENANT_B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      userA1 = await makeUser("a1", TENANT_A);
      userA2 = await makeUser("a2", TENANT_A);
      userB = await makeUser("b1", TENANT_B);
      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente A", tenantId: TENANT_A },
      });
      departmentB = await prisma.department.create({
        data: {
          name: `Depto B ${suffix}`,
          code: `B${Date.now()}`,
          tenantId: TENANT_B,
        },
      });
    });

    afterAll(async () => {
      const tenants = { in: [TENANT_A, TENANT_B] };
      await prisma.reminder.deleteMany({
        where: { agendaEvent: { tenantId: tenants } },
      });
      await prisma.agendaEvent.deleteMany({ where: { tenantId: tenants } });
      await prisma.agreement.deleteMany({ where: { tenantId: tenants } });
      await prisma.client.deleteMany({ where: { tenantId: tenants } });
      await prisma.department.deleteMany({ where: { tenantId: tenants } });
      const users = await prisma.user.findMany({
        where: { email: { endsWith: `${suffix}@example.test` } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      await prisma.userDepartment.deleteMany({
        where: { userId: { in: ids } },
      });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: tenants },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      await prisma.tenant
        .deleteMany({ where: { id: tenants } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    const eventInput = (overrides: Record<string, unknown>) =>
      ({
        title: `Evento ${suffix}`,
        category: "REUNIAO",
        date: "2026-12-10",
        allDay: true,
        modality: "presencial",
        createMeet: false,
        priority: "normal",
        participantIds: [],
        reminderOffsets: [],
        ...overrides,
      }) as never;

    it("agenda (criar): participante de B é recusado em A, sem gravar evento", async () => {
      await expect(
        createAgendaEvent(
          eventInput({ participantIds: [userA2.id, userB.id] }),
          TENANT_A,
          userA1.id,
        ),
      ).rejects.toBeInstanceOf(UserNotInTenantError);
      await expect(
        createAgendaEvent(
          eventInput({ responsibleId: userB.id }),
          TENANT_A,
          userA1.id,
        ),
      ).rejects.toBeInstanceOf(UserNotInTenantError);
      expect(
        await prisma.agendaEvent.count({ where: { tenantId: TENANT_A } }),
      ).toBe(0);
    });

    it("agenda (editar): não troca participantes por usuário de B", async () => {
      const created = await createAgendaEvent(
        eventInput({ participantIds: [userA2.id] }),
        TENANT_A,
        userA1.id,
      );

      await expect(
        updateAgendaEvent(
          created.id,
          TENANT_A,
          eventInput({ status: "AGENDADO", participantIds: [userB.id] }),
          userA1.id,
        ),
      ).rejects.toBeInstanceOf(UserNotInTenantError);

      const after = await prisma.agendaEvent.findUnique({
        where: { id: created.id },
        select: { participants: { select: { id: true } } },
      });
      expect(after?.participants.map((p) => p.id)).toEqual([userA2.id]);
    });

    it("lembrete: vínculo ANTIGO com usuário de B não recebe e-mail", async () => {
      // Simula dado gravado antes da correção, direto no banco.
      const legacy = await prisma.agendaEvent.create({
        data: {
          tenant: { connect: { id: TENANT_A } },
          title: `Legado ${suffix}`,
          start: new Date(Date.now() + 3 * 3_600_000),
          end: new Date(Date.now() + 4 * 3_600_000),
          allDay: false,
          category: "REUNIAO",
          categorySource: "MANUAL",
          origin: "INTERNO",
          responsible: { connect: { id: userB.id } },
          participants: { connect: [{ id: userA2.id }, { id: userB.id }] },
        },
      });
      await prisma.reminder.create({
        data: {
          agendaEventId: legacy.id,
          offsetMinutes: 60,
          scheduledFor: new Date(Date.now() - 60_000),
          status: "PENDING",
        },
      });
      sendMail.mockClear();

      await sweepDueReminders(TENANT_A);

      const recipients = sendMail.mock.calls.flatMap(
        (c) => (c[0] as { to: string[] }).to,
      );
      expect(recipients).toContain(userA2.email);
      expect(recipients).not.toContain(userB.email);
    });

    it("listagens (Fase 2.1): agenda e kanban não mostram o responsável de B", async () => {
      // O evento legado do teste anterior tem responsável de B.
      const legacy = await prisma.agendaEvent.findFirstOrThrow({
        where: { tenantId: TENANT_A, title: `Legado ${suffix}` },
        select: { id: true },
      });

      const agenda = await getAgenda(TENANT_A);
      const inAgenda = agenda.find(
        (i) => i.kind === "agenda_event" && i.id === legacy.id,
      ) as { responsibleId: number | null; responsibleName: string | null };
      expect(inAgenda).toBeDefined();
      expect(inAgenda.responsibleId).toBeNull();
      expect(inAgenda.responsibleName).toBeNull();

      // O kanban não lista reuniões: um segundo vínculo antigo, tipo Tarefa.
      const legacyTask = await prisma.agendaEvent.create({
        data: {
          tenant: { connect: { id: TENANT_A } },
          title: `Tarefa legado ${suffix}`,
          start: new Date(Date.now() + 3 * 3_600_000),
          allDay: false,
          category: "TAREFA",
          categorySource: "MANUAL",
          origin: "INTERNO",
          responsible: { connect: { id: userB.id } },
        },
      });
      const kanban = await getKanbanItems(TENANT_A);
      const inKanban = kanban.find(
        (i) => i.kind === "agenda_event" && i.id === legacyTask.id,
      );
      expect(inKanban).toBeDefined();
      expect(inKanban?.responsibleId).toBeNull();
      expect(inKanban?.responsibleName).toBeNull();

      // Nada do nome de B aparece em nenhum item das duas listagens.
      const names = [...agenda, ...kanban].map((i) =>
        "responsibleName" in i ? i.responsibleName : null,
      );
      expect(names).not.toContain("Usuário b1");
    });

    it("acordo: responsável de B é recusado em A", async () => {
      await expect(
        createAgreement(
          {
            clientId: clientA.id,
            responsibleId: userB.id,
            installments: [],
          } as never,
          TENANT_A,
          userA1.id,
          { skipWarnings: true },
        ),
      ).rejects.toBeInstanceOf(UserNotInTenantError);
      expect(
        await prisma.agreement.count({ where: { tenantId: TENANT_A } }),
      ).toBe(0);
    });

    it("usuário: gestor ou departamento de B são recusados em A", async () => {
      await expect(
        createUser(
          {
            name: "Novo A",
            email: `novo-a-${suffix}@example.test`,
            status: "ACTIVE",
            managerId: userB.id,
            additionalDepartmentIds: [],
          } as never,
          userA1.id,
          TENANT_A,
          "ADMIN",
        ),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        createUser(
          {
            name: "Novo A",
            email: `novo-a-${suffix}@example.test`,
            status: "ACTIVE",
            primaryDepartmentId: departmentB.id,
            additionalDepartmentIds: [],
          } as never,
          userA1.id,
          TENANT_A,
          "ADMIN",
        ),
      ).rejects.toMatchObject({ status: 400 });
      expect(
        await prisma.user.count({
          where: { email: `novo-a-${suffix}@example.test` },
        }),
      ).toBe(0);
    });
  },
);
