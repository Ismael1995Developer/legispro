import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-023 — antes, o arquivo era salvo em disco ANTES de validar o limite
 * de linhas de cada aba. Se a planilha "Clientes" (primeira) estivesse OK
 * mas "Processos" (segunda) excedesse o limite, a rota já tinha salvo o
 * arquivo e criado o lote de Clientes antes de descobrir o problema e
 * devolver 400 — o arquivo (e o lote parcial) ficavam órfãos para sempre.
 */

const authMock = vi.hoisted(() => ({
  requireImportAccess: vi.fn().mockResolvedValue({ id: 1 }),
}));
vi.mock("@/lib/auth", () => authMock);

const tenantMock = vi.hoisted(() => ({
  resolveTenantContext: vi
    .fn()
    .mockResolvedValue({ tenantId: "t1", modules: null }),
}));
vi.mock("@/lib/tenant/context", () => tenantMock);

const workbookMock = vi.hoisted(() => ({
  loadWorkbookFromBuffer: vi.fn().mockResolvedValue({}),
  findSheet: vi.fn().mockReturnValue({}), // presença checada, conteúdo não importa aqui
  parseSheet: vi.fn(),
  autoMapHeaders: vi.fn().mockReturnValue({}),
}));
vi.mock("@/lib/dados/workbook", () => workbookMock);

const storageMock = vi.hoisted(() => ({
  saveImportFile: vi
    .fn()
    .mockResolvedValue({ storagePath: "/var/imports/x.xlsx" }),
  hashFile: vi.fn().mockReturnValue("hash123"),
}));
vi.mock("@/lib/dados/storage", () => storageMock);

const repoMock = vi.hoisted(() => ({
  createImportBatch: vi.fn().mockResolvedValue({ id: 1 }),
  setBatchStatus: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/dados/repository", () => repoMock);

const { POST } = await import("./route");

function makeRequest(file: File) {
  const form = new FormData();
  form.append("file", file);
  return new NextRequest(
    "http://localhost/api/painel/dados/completo/importar/upload",
    {
      method: "POST",
      body: form,
    },
  );
}

function makeXlsxFile(sizeBytes = 100) {
  return new File([new Uint8Array(sizeBytes)], "planilha.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

describe("POST /api/painel/dados/completo/importar/upload — BUG-023", () => {
  beforeEach(() => vi.clearAllMocks());

  it("aba além da primeira excedendo o limite: NÃO salva arquivo nem cria lote nenhum (nem o da primeira aba, que era válida)", async () => {
    // Clientes (1ª aba, no ALL_ADAPTERS): poucas linhas, válida.
    // Processos (2ª aba): excede o limite.
    // Acordos (3ª aba): nunca deveria nem ser processada/importar.
    workbookMock.parseSheet
      .mockReturnValueOnce({ headers: [], rows: Array(5).fill({}) }) // Clientes: OK
      .mockReturnValueOnce({ headers: [], rows: Array(999_999).fill({}) }); // Processos: estoura

    const res = await POST(makeRequest(makeXlsxFile()));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("Processos");

    // A causa raiz do BUG-023: nada foi salvo nem criado, nem para a aba
    // que já tinha sido validada com sucesso antes da que falhou.
    expect(storageMock.saveImportFile).not.toHaveBeenCalled();
    expect(repoMock.createImportBatch).not.toHaveBeenCalled();
  });

  it("todas as abas dentro do limite: salva o arquivo e cria um lote por aba", async () => {
    workbookMock.parseSheet.mockReturnValue({ headers: [], rows: [{}] });

    const res = await POST(makeRequest(makeXlsxFile()));
    expect(res.status).toBe(200);

    expect(storageMock.saveImportFile).toHaveBeenCalledTimes(1);
    expect(repoMock.createImportBatch).toHaveBeenCalledTimes(3); // Clientes/Processos/Acordos
    // Fase 1.2F (AUD-4): todo lote nasce com o tenant ATIVO resolvido no
    // servidor, nunca vindo do corpo da requisição.
    for (const call of repoMock.createImportBatch.mock.calls) {
      expect(call[0].tenantId).toBe("t1");
    }
  });
});
