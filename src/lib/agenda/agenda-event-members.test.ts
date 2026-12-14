/**
 * SEC-003 (docs/reliability/SECURITY.md) — regressão: responsável e
 * participantes de um evento da agenda precisam ter vínculo ATIVO com o
 * escritório. Um id de usuário de outro escritório é recusado ANTES de
 * gravar, e nada vai para o Google, para o aviso ou para os lembretes.
 *
 * Cobertura real contra o banco (dois escritórios): ver
 * `src/lib/tenant/sec-003-agenda-members.integration.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  client: { findFirst: vi.fn() },
  process: { findFirst: vi.fn() },
  tenantMembership: { findMany: vi.fn() },
  agendaEvent: {
    create: vi.fn(),
    update: vi.fn(),
    findFirst: vi.fn(),
  },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

const google = vi.hoisted(() => ({
  upsertCalendarEvent: vi.fn().mockResolvedValue(null),
  createStandaloneEvent: vi.fn().mockResolvedValue(null),
  deleteCalendarEvent: vi.fn().mockResolvedValue(undefined),
  getGoogleStatus: vi.fn().mockResolvedValue({ connected: false }),
}));
vi.mock("@/lib/integracoes/google", () => google);

const notifyAgendaEvent = vi.hoisted(() => vi.fn());
vi.mock("./notify", () => ({ notifyAgendaEvent }));
const reminders = vi.hoisted(() => ({
  syncReminders: vi.fn(),
  cancelReminders: vi.fn(),
}));
vi.mock("./reminder-repository", () => reminders);
vi.mock("./action-sync", () => ({ applyAgendaEventToAction: vi.fn() }));

const { createAgendaEvent, updateAgendaEvent, AGENDA_MEMBER_ERROR } =
  await import("./agenda-event-repository");
const { UserNotInTenantError } = await import("@/lib/tenant/assert-in-tenant");

const TENANT_A = "tenant-a";
/** Membros ativos do escritório A no "banco" simulado. */
const MEMBERS_A = new Set([10, 11, 12]);

function baseInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "Reunião",
    category: "REUNIAO",
    date: "2026-12-10",
    allDay: true,
    modality: "presencial",
    createMeet: false,
    priority: "normal",
    participantIds: [],
    reminderOffsets: [],
    ...overrides,
  } as never;
}

describe("SEC-003 — agenda só aceita membros do escritório", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Simula a consulta real: devolve só quem é membro ativo do tenant pedido.
    db.tenantMembership.findMany.mockImplementation(
      async ({
        where,
      }: {
        where: { userId: { in: number[] }; tenantId: string };
      }) =>
        where.tenantId === TENANT_A
          ? where.userId.in
              .filter((id) => MEMBERS_A.has(id))
              .map((userId) => ({ userId }))
          : [],
    );
    db.agendaEvent.create.mockResolvedValue({ id: 1, responsible: null });
    db.agendaEvent.update.mockResolvedValue({
      id: 1,
      location: null,
      responsible: null,
    });
  });

  it("create: participante de OUTRO escritório é recusado e nada é gravado", async () => {
    await expect(
      createAgendaEvent(baseInput({ participantIds: [11, 999] }), TENANT_A, 10),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
    await expect(
      createAgendaEvent(baseInput({ participantIds: [999] }), TENANT_A, 10),
    ).rejects.toMatchObject({ status: 400, message: AGENDA_MEMBER_ERROR });

    expect(db.agendaEvent.create).not.toHaveBeenCalled();
    expect(google.upsertCalendarEvent).not.toHaveBeenCalled();
    expect(notifyAgendaEvent).not.toHaveBeenCalled();
    expect(reminders.syncReminders).not.toHaveBeenCalled();
  });

  it("create: responsável de OUTRO escritório é recusado", async () => {
    await expect(
      createAgendaEvent(baseInput({ responsibleId: 999 }), TENANT_A, 10),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
    expect(db.agendaEvent.create).not.toHaveBeenCalled();
  });

  it("create: a checagem usa o escritório da sessão e inclui o responsável padrão", async () => {
    await createAgendaEvent(
      baseInput({ participantIds: [11, 12] }),
      TENANT_A,
      10,
    );

    expect(db.tenantMembership.findMany).toHaveBeenCalledWith({
      where: {
        userId: { in: [10, 11, 12] },
        tenantId: TENANT_A,
        active: true,
        user: { kind: "HUMAN" },
      },
      select: { userId: true },
    });
    expect(db.agendaEvent.create).toHaveBeenCalledTimes(1);
  });

  it("create: o mesmo usuário, membro só de outro escritório, é recusado em A", async () => {
    // 999 é membro de B, não de A: a consulta filtra por tenantId.
    await expect(
      createAgendaEvent(baseInput({ responsibleId: 999 }), TENANT_A, 10),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
  });

  it("update: participante de OUTRO escritório é recusado e nada é gravado", async () => {
    db.agendaEvent.findFirst.mockResolvedValue({ id: 1, tenantId: TENANT_A });

    await expect(
      updateAgendaEvent(
        1,
        TENANT_A,
        baseInput({ status: "AGENDADO", participantIds: [11, 999] }),
        10,
      ),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("update: responsável de OUTRO escritório é recusado", async () => {
    db.agendaEvent.findFirst.mockResolvedValue({ id: 1, tenantId: TENANT_A });

    await expect(
      updateAgendaEvent(
        1,
        TENANT_A,
        baseInput({ status: "AGENDADO", responsibleId: 999 }),
        10,
      ),
    ).rejects.toBeInstanceOf(UserNotInTenantError);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("update: evento de outro escritório continua 'não encontrado' (antes de validar membros)", async () => {
    db.agendaEvent.findFirst.mockResolvedValue(null);

    await expect(
      updateAgendaEvent(1, TENANT_A, baseInput({ participantIds: [999] }), 10),
    ).resolves.toBeNull();
    expect(db.tenantMembership.findMany).not.toHaveBeenCalled();
  });
});
