import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * BUG-013 — o wizard tinha 4 requisições HTTP sequenciais e independentes;
 * uma falha na última deixava cliente/processo/lançamento órfãos. Estes
 * testes provam a substituição: tudo dentro de UMA `$transaction`, cliente/
 * processo resolvidos no servidor e injetados (nunca confiados ao payload),
 * e qualquer falha aborta tudo.
 *
 * Fase 1.2E (MT-4) — wizard migrado para tenant context: `tenantId`
 * obrigatório (segundo parâmetro), cliente EXISTENTE buscado via
 * `findFirst({ id, tenantId })` (antes `findUnique({ id })` cru).
 */

const TENANT = "t1";

const clientMock = vi.hoisted(() => ({ findFirst: vi.fn() }));
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) => cb({ client: clientMock })),
);
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction, client: clientMock },
}));

const createClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/clientes/client-repository", () => ({ createClient }));

const createProcess = vi.hoisted(() => vi.fn());
vi.mock("@/lib/processos/process-repository", () => ({ createProcess }));

const createEntries = vi.hoisted(() => vi.fn());
vi.mock("@/lib/financeiro/finance-repository", () => ({ createEntries }));

const createAttendance = vi.hoisted(() => vi.fn());
vi.mock("./repository", () => ({ createAttendance }));

const { runAttendanceWizard, AttendanceWizardError } = await import("./wizard");

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    client: {
      mode: "new",
      data: { type: "PF", name: "Cliente Teste" },
    },
    attendance: { area: "trabalhista" },
    ...overrides,
  };
}

describe("runAttendanceWizard — BUG-013", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cliente novo + processo + honorários + atendimento: tudo dentro de UMA $transaction, na ordem certa, com ids e tenantId injetados", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createProcess.mockResolvedValue({ id: 200 });
    createEntries.mockResolvedValue([{ id: 1 }]);
    createAttendance.mockResolvedValue({ id: 300 });

    const result = await runAttendanceWizard(
      validPayload({
        process: {
          processNumber: "12345678901234567890",
          area: "trabalhista",
        },
        financialEntry: {
          type: "receita",
          description: "Honorários",
          amount: "1000",
          dueDate: "2026-10-10",
        },
      }),
      TENANT,
      9,
    );

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      clientId: 100,
      processId: 200,
      attendanceId: 300,
    });

    expect(createClient).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Cliente Teste" }),
      TENANT,
      9,
      expect.anything(),
    );
    // Processo recebeu o clientId RESOLVIDO pelo servidor, não algo vindo
    // pronto do payload (nem existia no payload) — e o tenantId ativo.
    expect(createProcess).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100 }),
      TENANT,
      9,
      expect.anything(),
    );
    // Honorários recebeu clientId E processId injetados, mais o tenantId.
    // Sem tela de confirmação de avisos no wizard: as recusas duras seguem.
    expect(createEntries).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100, processId: 200 }),
      TENANT,
      9,
      expect.anything(),
      { skipWarnings: true },
    );
    // Atendimento recebeu os dois também, mais o tenantId.
    expect(createAttendance).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: 100, processId: 200 }),
      TENANT,
      9,
      expect.anything(),
    );
  });

  it("cliente EXISTENTE: não chama createClient, busca filtrado por tenant, só valida que existe", async () => {
    clientMock.findFirst.mockResolvedValue({ id: 55 });
    createAttendance.mockResolvedValue({ id: 1 });

    const result = await runAttendanceWizard(
      validPayload({ client: { mode: "existing", id: 55 } }),
      TENANT,
      9,
    );

    expect(createClient).not.toHaveBeenCalled();
    expect(clientMock.findFirst).toHaveBeenCalledWith({
      where: { id: 55, tenantId: TENANT },
      select: { id: true },
    });
    expect(result.clientId).toBe(55);
  });

  it("cliente existente de OUTRO tenant (ou que não existe): rejeita, nunca cria o atendimento (anti-IDOR)", async () => {
    clientMock.findFirst.mockResolvedValue(null);

    await expect(
      runAttendanceWizard(
        validPayload({ client: { mode: "existing", id: 999 } }),
        TENANT,
        9,
      ),
    ).rejects.toThrow(AttendanceWizardError);
    expect(createAttendance).not.toHaveBeenCalled();
  });

  it("processo pré-processual é recusado: caso novo nasce no workflow, não como processo", async () => {
    createClient.mockResolvedValue({ id: 100 });

    await expect(
      runAttendanceWizard(
        validPayload({ process: { status: "pre_protocolo" } }),
        TENANT,
        9,
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect(createProcess).not.toHaveBeenCalled();
    expect(createEntries).not.toHaveBeenCalled();
    expect(createAttendance).not.toHaveBeenCalled();
  });

  it("falha na criação do PROCESSO aborta tudo — nunca chega a criar honorários/atendimento", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createProcess.mockRejectedValue(new Error("CNJ inválido"));

    await expect(
      runAttendanceWizard(
        validPayload({ process: { processNumber: "invalido" } }),
        TENANT,
        9,
      ),
    ).rejects.toThrow();

    expect(createEntries).not.toHaveBeenCalled();
    expect(createAttendance).not.toHaveBeenCalled();
  });

  it("falha na criação do ATENDIMENTO (última etapa) ainda assim é reportada como erro — a transação do mock não desfaz de verdade, mas a função rejeita, provando que o chamador NUNCA recebe sucesso parcial", async () => {
    createClient.mockResolvedValue({ id: 100 });
    createAttendance.mockRejectedValue(new Error("Falha ao registrar"));

    await expect(
      runAttendanceWizard(validPayload(), TENANT, 9),
    ).rejects.toThrow();
  });

  it("payload sem 'attendance' é rejeitado antes mesmo de abrir a transação", async () => {
    await expect(
      runAttendanceWizard({ client: { mode: "existing", id: 1 } }, TENANT, 9),
    ).rejects.toThrow(AttendanceWizardError);
    expect($transaction).not.toHaveBeenCalled();
  });

  it("dados de cliente novo inválidos (schema de clientes) viram AttendanceWizardError com status 400", async () => {
    await expect(
      runAttendanceWizard(
        validPayload({ client: { mode: "new", data: { type: "PF" } } }), // falta 'name'
        TENANT,
        9,
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(createClient).not.toHaveBeenCalled();
  });
});
