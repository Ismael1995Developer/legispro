import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const runExecution = vi.hoisted(() => vi.fn());
const claimBatchForExecution = vi.hoisted(() => vi.fn());
const requireBatchForEntity = vi.hoisted(() => vi.fn());

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (cb: () => unknown) => void cb(),
}));
vi.mock("@/lib/auth", () => ({
  requireImportAccess: vi.fn().mockResolvedValue({ id: 5 }),
}));
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: vi.fn().mockResolvedValue({ tenantId: "t1" }),
}));
vi.mock("@/lib/dados/batch-runner", () => ({ runExecution }));
vi.mock("@/lib/dados/repository", () => ({
  claimBatchForExecution,
  getImportBatch: vi.fn().mockResolvedValue({ id: 7, status: "PROCESSING" }),
}));
vi.mock("@/lib/dados/route-helpers", () => ({
  parseBatchId: (v: string) => Number(v),
  resolveEntityFromSlug: () => "AGREEMENT",
  assertEntityModule: () => undefined,
  requireBatchForEntity,
}));

import { POST } from "./route";

const params = {
  params: Promise.resolve({ entidade: "acordos", batchId: "7" }),
};
const req = () =>
  new NextRequest(
    "https://app.test/api/painel/dados/acordos/importar/7/confirmar",
    {
      method: "POST",
    },
  );

describe("POST …/importar/[batchId]/confirmar — Feature-031.4", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireBatchForEntity.mockResolvedValue({
      id: 7,
      mode: "IMPORT",
      status: "VALIDATED",
      totalRows: 3,
    });
  });

  it("primeiro pedido reivindica o lote e executa uma vez", async () => {
    claimBatchForExecution.mockResolvedValueOnce(true);

    const res = await POST(req(), params);

    expect(res.status).toBe(200);
    expect(runExecution).toHaveBeenCalledTimes(1);
  });

  it("pedido repetido (clique duplo) recebe 409 e NÃO executa o lote de novo", async () => {
    claimBatchForExecution.mockResolvedValueOnce(false);

    const res = await POST(req(), params);

    expect(res.status).toBe(409);
    expect(runExecution).not.toHaveBeenCalled();
  });
});
