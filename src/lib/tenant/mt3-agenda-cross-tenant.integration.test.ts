/**
 * Fase 1.2D (MT-3) — cross-tenant real contra o banco paralelo: Agenda,
 * Appointments (Booking), Deadlines, Hearings, AgendaEvent, LegalActions e
 * Reminders (agenda + EntityReminder), com Tenant A e Tenant B sintéticos.
 * Mesmo padrão dos arquivos irmãos (`mt1-cross-tenant.integration.test.ts`,
 * `mt2-cross-tenant.integration.test.ts`,
 * `financial-reports-cross-tenant.integration.test.ts`): `describe.skipIf`
 * fora do paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/mt3-agenda-cross-tenant.integration.test.ts
 */
import { createTestStage } from "@/lib/test-support/stages";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { PrismaClient } from "@prisma/client";
import { getAgenda } from "@/lib/agenda/repository";
import { getKanbanItems, moveKanbanItem } from "@/lib/agenda/kanban-repository";
import {
  addDeadline,
  addHearing,
  deleteDeadline,
  getDeadlineOwner,
  getHearingOwner,
  updateDeadline,
  updateHearing,
} from "@/lib/processos/process-repository";
import {
  createAgendaEvent,
  AgendaEventError,
} from "@/lib/agenda/agenda-event-repository";
import {
  createLegalAction,
  getLegalAction,
  listLegalActions,
  moveLegalAction,
  LegalActionError,
} from "@/lib/acoes/repository";
import {
  createReminder,
  listReminders,
  resolveReminder,
  ReminderError,
} from "@/lib/reminders/repository";
import { sweepDueReminders } from "@/lib/agenda/reminder-repository";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = isSafeTestDatabase(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2D (MT-3) — Agenda/Appointments/Deadlines/Hearings/LegalActions/Reminders tenant-safe (banco paralelo)",
  () => {
    const prisma = new PrismaClient();

    const TENANT_A_ID = "test-tenant-a-mt3";
    const TENANT_B_ID = "test-tenant-b-mt3";

    let clientA: { id: number };
    let clientB: { id: number };
    let processA: { id: number };
    let processB: { id: number };
    let deadlineB: { id: number };
    let hearingB: { id: number };
    let stageA: { id: number };
    // Fase 2.1: ator próprio do teste. Antes era o id fixo 1, que só existia
    // em banco já povoado (dev/paralelo) e quebrava num banco _test limpo.
    let actor: { id: number };
    let stageB: { id: number };

    beforeAll(async () => {
      if (!isSafeTestDatabase(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      await prisma.tenant.upsert({
        where: { id: TENANT_A_ID },
        update: {},
        create: { id: TENANT_A_ID, slug: TENANT_A_ID, name: "Tenant A (MT-3)" },
      });
      await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: { id: TENANT_B_ID, slug: TENANT_B_ID, name: "Tenant B (MT-3)" },
      });
      actor = await prisma.user.create({
        data: {
          name: "Ator MT-3",
          email: `ator-mt3-${Date.now()}@example.test`,
          passwordHash: "x",
        },
        select: { id: true },
      });

      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente Tenant A", tenantId: TENANT_A_ID },
      });
      clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente Tenant B", tenantId: TENANT_B_ID },
      });
      processA = await prisma.process.create({
        data: { clientId: clientA.id, area: "civil", tenantId: TENANT_A_ID },
      });
      processB = await prisma.process.create({
        data: { clientId: clientB.id, area: "civil", tenantId: TENANT_B_ID },
      });

      deadlineB = await prisma.deadline.create({
        data: {
          processId: processB.id,
          title: "Prazo Tenant B",
          dueDate: new Date("2026-12-01T12:00:00-03:00"),
        },
      });
      hearingB = await prisma.hearing.create({
        data: {
          processId: processB.id,
          date: new Date("2026-12-05T14:00:00-03:00"),
          type: "Instrução",
        },
      });

      stageA = await createTestStage(prisma, {
        tenantId: TENANT_A_ID,
        key: "NOVA",
        name: "Nova",
      });
      stageB = await createTestStage(prisma, {
        tenantId: TENANT_B_ID,
        key: "NOVA",
        name: "Nova",
      });

      await prisma.booking.create({
        data: {
          tenantId: TENANT_A_ID,
          clientName: "Cliente A",
          clientEmail: "a@example.com",
          clientPhone: "51999999999",
          lawyerName: "Advogado A",
          lawyerEmail: "adv-a@example.com",
          preferredDate: "2026-12-10",
          preferredTime: "10:00",
          status: "CONFIRMADO",
        },
      });
      await prisma.booking.create({
        data: {
          tenantId: TENANT_B_ID,
          clientName: "Cliente B",
          clientEmail: "b@example.com",
          clientPhone: "51988888888",
          lawyerName: "Advogado B",
          lawyerEmail: "adv-b@example.com",
          preferredDate: "2026-12-10",
          preferredTime: "11:00",
          status: "CONFIRMADO",
        },
      });
    });

    afterAll(async () => {
      await prisma.reminder.deleteMany({
        where: { deadline: { processId: { in: [processA.id, processB.id] } } },
      });
      await prisma.entityReminder.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.legalActionStageHistory.deleteMany({
        where: { action: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } } },
      });
      await prisma.legalAction.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.legalActionStage.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.agendaEvent.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.booking.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.deadline.deleteMany({
        where: { processId: { in: [processA.id, processB.id] } },
      });
      await prisma.hearing.deleteMany({
        where: { processId: { in: [processA.id, processB.id] } },
      });
      await prisma.process.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.client.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      if (actor) await prisma.user.deleteMany({ where: { id: actor.id } });
      await prisma.tenant
        .deleteMany({ where: { id: { in: [TENANT_A_ID, TENANT_B_ID] } } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("Deadlines — cross-tenant via Process", () => {
      it("addDeadline: Tenant A não consegue criar prazo em Process do Tenant B (BLOCK)", async () => {
        await expect(
          addDeadline(processB.id, TENANT_A_ID, {
            title: "Tentativa cross-tenant",
            dueDate: "2026-12-01",
            priority: "normal",
          } as never),
        ).rejects.toThrow("Processo não encontrado");
      });

      it("getDeadlineOwner/updateDeadline/deleteDeadline: Tenant A não enxerga prazo do Tenant B (BLOCK)", async () => {
        expect(
          await getDeadlineOwner(processB.id, TENANT_A_ID, deadlineB.id),
        ).toBeNull();
        await expect(
          updateDeadline(processB.id, TENANT_A_ID, deadlineB.id, {
            title: "hackeado",
          } as never),
        ).rejects.toThrow("Prazo não encontrado");
        await expect(
          deleteDeadline(processB.id, TENANT_A_ID, deadlineB.id),
        ).rejects.toThrow("Prazo não encontrado");
        const stillThere = await prisma.deadline.findUnique({
          where: { id: deadlineB.id },
        });
        expect(stillThere).not.toBeNull();
        expect(stillThere?.title).toBe("Prazo Tenant B");
      });
    });

    describe("Hearings — cross-tenant via Process", () => {
      it("addHearing: Tenant A não consegue criar audiência em Process do Tenant B (BLOCK)", async () => {
        await expect(
          addHearing(processB.id, TENANT_A_ID, {
            date: "2026-12-05",
            type: "Instrução",
            priority: "normal",
          } as never),
        ).rejects.toThrow("Processo não encontrado");
      });

      it("getHearingOwner/updateHearing: Tenant A não enxerga audiência do Tenant B (BLOCK)", async () => {
        expect(
          await getHearingOwner(processB.id, TENANT_A_ID, hearingB.id),
        ).toBeNull();
        await expect(
          updateHearing(processB.id, TENANT_A_ID, hearingB.id, {
            type: "hackeado",
          } as never),
        ).rejects.toThrow("Audiência não encontrada");
      });
    });

    describe("Agenda consolidada + Kanban", () => {
      it("getAgenda(Tenant A) não contém nenhum item do Tenant B", async () => {
        const itemsA = await getAgenda(TENANT_A_ID);
        const itemsB = await getAgenda(TENANT_B_ID);
        // `id` sozinho não basta (Deadline/Hearing/Booking/AgendaEvent têm
        // sequences independentes — um `Deadline.id` pode coincidir
        // numericamente com um `Booking.id` de outro tenant); o par
        // (kind, id) é que identifica o item de verdade.
        expect(
          itemsA.some((i) => i.kind === "prazo" && i.id === deadlineB.id),
        ).toBe(false);
        expect(
          itemsA.some((i) => i.kind === "audiencia" && i.id === hearingB.id),
        ).toBe(false);
        expect(itemsB.length).toBeGreaterThan(0);
      });

      it("getKanbanItems(Tenant A) não contém cards do Tenant B", async () => {
        const kanbanA = await getKanbanItems(TENANT_A_ID);
        expect(
          kanbanA.some((c) => c.kind === "prazo" && c.id === deadlineB.id),
        ).toBe(false);
      });

      it("moveKanbanItem: Tenant A não move prazo do Tenant B (BLOCK)", async () => {
        const result = await moveKanbanItem(
          "prazo",
          deadlineB.id,
          TENANT_A_ID,
          "CONCLUIDO",
        );
        expect(result.ok).toBe(false);
        const stillThere = await prisma.deadline.findUnique({
          where: { id: deadlineB.id },
        });
        expect(stillThere?.completedAt).toBeNull();
      });
    });

    describe("AgendaEvent — relação com Client de outro tenant", () => {
      it("createAgendaEvent: Tenant A não vincula Client do Tenant B (BLOCK)", async () => {
        await expect(
          createAgendaEvent(
            {
              title: "Reunião cross-tenant",
              category: "REUNIAO",
              date: "2026-12-10",
              allDay: true,
              modality: "presencial",
              createMeet: false,
              priority: "normal",
              clientId: clientB.id,
              participantIds: [],
              reminderOffsets: [],
            } as never,
            TENANT_A_ID,
            actor.id,
          ),
        ).rejects.toBeInstanceOf(AgendaEventError);
      });
    });

    describe("LegalActions — relação com Client/Process de outro tenant", () => {
      it("createLegalAction: Tenant A não vincula Client do Tenant B (BLOCK)", async () => {
        await expect(
          createLegalAction(
            {
              title: "Ação cross-tenant",
              actionType: "Cível",
              clientId: clientB.id,
              priority: "normal",
              checklist: [],
              documentIds: [],
            } as never,
            TENANT_A_ID,
            actor.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
      });

      it("createLegalAction: Tenant A não vincula Process do Tenant B (BLOCK)", async () => {
        await expect(
          createLegalAction(
            {
              title: "Ação cross-tenant",
              actionType: "Cível",
              clientId: clientA.id,
              processId: processB.id,
              priority: "normal",
              checklist: [],
              documentIds: [],
            } as never,
            TENANT_A_ID,
            actor.id,
          ),
        ).rejects.toBeInstanceOf(LegalActionError);
      });

      it("CRUD tenant-safe: cria em A, lista/lê só em A, nunca aparece em B", async () => {
        const created = await createLegalAction(
          {
            title: "Ação real Tenant A",
            actionType: "Cível",
            clientId: clientA.id,
            stageId: stageA.id,
            priority: "normal",
            checklist: [],
            documentIds: [],
          } as never,
          TENANT_A_ID,
          actor.id,
        );

        expect(await getLegalAction(created.id, TENANT_B_ID)).toBeNull();
        const listA = await listLegalActions(TENANT_A_ID, {
          page: 1,
          view: "list",
        } as never);
        const listB = await listLegalActions(TENANT_B_ID, {
          page: 1,
          view: "list",
        } as never);
        expect(listA.actions.some((a) => a.id === created.id)).toBe(true);
        expect(listB.actions.some((a) => a.id === created.id)).toBe(false);

        await expect(
          moveLegalAction(created.id, stageB.id, TENANT_B_ID, actor.id),
        ).rejects.toBeInstanceOf(LegalActionError);
      });
    });

    describe("Reminders (EntityReminder genérico) — cross-tenant", () => {
      it("createReminder + resolveReminder: Tenant B não resolve lembrete do Tenant A (BLOCK)", async () => {
        const reminder = await createReminder(
          {
            targetType: "PROCESS",
            targetId: processA.id,
            title: "Lembrete Tenant A",
            dueAt: "2026-12-01T12:00:00-03:00",
          } as never,
          TENANT_A_ID,
          actor.id,
        );

        expect(
          (await listReminders(TENANT_B_ID, {} as never)).some(
            (r) => r.id === reminder.id,
          ),
        ).toBe(false);
        await expect(
          resolveReminder(reminder.id, TENANT_B_ID, actor.id),
        ).rejects.toBeInstanceOf(ReminderError);
      });
    });

    describe("Reminders (agenda, offset-based) — cron sweep tenant-safe", () => {
      it("sweepDueReminders(Tenant A) nunca dispara/toca lembrete vencido do Tenant B", async () => {
        const dueSoon = new Date(Date.now() - 60_000); // já vencido
        await prisma.reminder.create({
          data: {
            deadlineId: deadlineB.id,
            offsetMinutes: 60,
            scheduledFor: dueSoon,
            status: "PENDING",
          },
        });

        const resultA = await sweepDueReminders(TENANT_A_ID);
        // Nada do Tenant A foi criado com lembrete vencido — sent/failed devem
        // ser 0, mas o ponto crítico é que o lembrete do Tenant B continua
        // PENDING (nunca processado pela varredura de A).
        void resultA;
        const stillPending = await prisma.reminder.findFirst({
          where: { deadlineId: deadlineB.id },
        });
        expect(stillPending?.status).toBe("PENDING");
      });
    });
  },
);
