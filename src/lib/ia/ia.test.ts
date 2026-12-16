import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.fn();
const processFindFirst = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    courtPublication: { findFirst: (...a: unknown[]) => findFirst(...a) },
    process: { findFirst: (...a: unknown[]) => processFindFirst(...a) },
  },
}));

import {
  fetchIaStatus,
  readIaBridgeConfig,
  runIaTask,
} from "./leadforge-client";
import { applicableCadastroFields, iaBlocker } from "./proposal";
import {
  IaRequestError,
  iaPermissionFor,
  iaRunSchema,
  resolveIaText,
} from "./service";

const config = { baseUrl: "https://lf.test", secret: "s".repeat(40) };

beforeEach(() => {
  findFirst.mockReset();
  processFindFirst.mockReset();
});

describe("ponte de IA: cliente", () => {
  it("sem URL ou segredo a ponte fica desligada", () => {
    expect(readIaBridgeConfig({})).toBeNull();
    expect(
      readIaBridgeConfig({
        LEADFORGE_BRIDGE_URL: "ftp://x",
        LEGISPRO_PLATFORM_SECRET: "k",
      }),
    ).toBeNull();
    expect(
      readIaBridgeConfig({
        LEADFORGE_BRIDGE_URL: "https://lf.test/",
        LEGISPRO_PLATFORM_SECRET: " k ",
      }),
    ).toEqual({ baseUrl: "https://lf.test", secret: "k" });
  });

  it("manda o segredo no cabeçalho e devolve o erro da LeadForge", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Saldo de IA insuficiente.",
          code: "INSUFFICIENT_BALANCE",
        }),
        { status: 402 },
      ),
    );
    const result = await runIaTask(
      config,
      {
        tenantSlug: "org-abc12345",
        task: "corrigir_texto",
        text: "texto",
        requestId: "a".repeat(32),
      },
      fetchImpl,
    );
    expect(result).toEqual({
      ok: false,
      status: 402,
      code: "INSUFFICIENT_BALANCE",
      error: "Saldo de IA insuficiente.",
    });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://lf.test/api/platform/legispro/ia");
    expect(init.headers["x-platform-secret"]).toBe(config.secret);
  });

  it("falha de rede vira indisponível, sem lançar", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("down"));
    expect(
      await fetchIaStatus(config, "org-abc12345", fetchImpl),
    ).toMatchObject({
      ok: false,
      code: "UNREACHABLE",
    });
  });
});

describe("serviço de IA: texto dentro do escritório", () => {
  it("resumo lê a publicação só do próprio escritório", async () => {
    findFirst.mockResolvedValue({ text: "Intime-se.", process: null });
    const text = await resolveIaText(
      { task: "resumo_publicacao", publicationId: 7 },
      "tenant-a",
    );
    expect(text).toBe("Intime-se.");
    expect(findFirst.mock.calls[0]![0].where).toEqual({
      id: 7,
      tenantId: "tenant-a",
    });
  });

  it("processo em segredo de justiça nunca vai para a IA", async () => {
    findFirst.mockResolvedValue({
      text: "Sigiloso",
      process: { segredoJustica: true },
    });
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 7 }, "t"),
    ).rejects.toBeInstanceOf(IaRequestError);
    findFirst.mockResolvedValue(null);
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 8 }, "t"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("correção e cadastro usam o texto da tela; permissão por tarefa", async () => {
    expect(
      await resolveIaText({ task: "corrigir_texto", text: "ola mundo" }, "t"),
    ).toBe("ola mundo");
    expect(findFirst).not.toHaveBeenCalled();
    expect(iaPermissionFor("resumo_publicacao")).toEqual({
      resource: "processes",
      action: "VIEW",
    });
    expect(iaPermissionFor("preencher_cadastro").resource).toBe("clients");
    expect(
      iaRunSchema.safeParse({
        task: "corrigir_texto",
        text: "x".repeat(12_001),
      }).success,
    ).toBe(false);
    expect(
      iaRunSchema.safeParse({ task: "prompt_livre", text: "faça algo" })
        .success,
    ).toBe(false);
  });
});

describe("proposta na tela", () => {
  it("bloqueio: esconde sem IA; explica termos e saldo", () => {
    expect(iaBlocker(null)).toBe("unavailable");
    expect(iaBlocker({ available: true, enabled: true, models: [] })).toBe(
      "unavailable",
    );
    const ok = {
      available: true,
      enabled: true,
      termsAccepted: true,
      balanceCents: 100,
      models: [{}],
    };
    expect(iaBlocker(ok)).toBeNull();
    expect(iaBlocker({ ...ok, termsAccepted: false })).toMatch(/termos/);
    expect(iaBlocker({ ...ok, balanceCents: 0 })).toMatch(/saldo/);
  });

  it("cadastro: só campos do formulário, com máscara e vocabulário", () => {
    expect(
      applicableCadastroFields(
        {
          name: "Maria",
          cpf: "12345678909",
          type: "PX",
          maritalStatus: "noivo",
          senha: "x",
        },
        ["name", "cpf", "type", "maritalStatus"],
      ),
    ).toEqual([
      ["name", "Maria"],
      ["cpf", "123.456.789-09"],
    ]);
  });
});

describe("serviço de IA: escopo e segredo de justiça (Feature-031.7)", () => {
  const ctx = { userId: 5, departmentPeerIds: [5, 6] };

  it("quem só vê os SEUS processos não resume publicação de processo alheio", async () => {
    findFirst.mockResolvedValue({
      text: "Intime-se.",
      processNumber: "00012345620268210001",
      process: { segredoJustica: false, responsibleLawyerId: 99 },
    });
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 7 }, "t", {
        scope: "SELF",
        ctx,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("escopo SELF libera o processo do próprio usuário; ALL libera qualquer um", async () => {
    findFirst.mockResolvedValue({
      text: "Intime-se.",
      processNumber: null,
      process: { segredoJustica: false, responsibleLawyerId: 5 },
    });
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 7 }, "t", {
        scope: "SELF",
        ctx,
      }),
    ).resolves.toBe("Intime-se.");

    findFirst.mockResolvedValue({
      text: "Outro.",
      processNumber: null,
      process: { segredoJustica: false, responsibleLawyerId: 99 },
    });
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 8 }, "t", {
        scope: "ALL",
        ctx,
      }),
    ).resolves.toBe("Outro.");
  });

  it("publicação SEM processo vinculado nega escopo não-ALL", async () => {
    findFirst.mockResolvedValue({
      text: "Solta.",
      processNumber: null,
      process: null,
    });
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 7 }, "t", {
        scope: "SELF",
        ctx,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("publicação sem vínculo, mas com CNJ de processo SIGILOSO do escritório, nunca vai para a IA", async () => {
    findFirst.mockResolvedValue({
      text: "Conteúdo sigiloso.",
      processNumber: "00012345620268210001",
      process: null,
    });
    processFindFirst.mockResolvedValue({ id: 3 });

    await expect(
      resolveIaText(
        { task: "resumo_publicacao", publicationId: 7 },
        "tenant-a",
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(processFindFirst.mock.calls[0]![0].where).toEqual({
      tenantId: "tenant-a",
      processNumber: "00012345620268210001",
      segredoJustica: true,
    });
  });

  it("Feature-074: comunicação classificada como SIGILOSO nunca vai para a IA", async () => {
    findFirst.mockResolvedValue({
      text: "Processo sigiloso.",
      category: "SIGILOSO",
      processNumber: null,
      process: null,
    });
    await expect(
      resolveIaText(
        { task: "resumo_publicacao", publicationId: 7 },
        "tenant-a",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("sem vínculo e sem processo sigiloso com aquele CNJ: segue normalmente", async () => {
    findFirst.mockResolvedValue({
      text: "Intime-se.",
      processNumber: "00012345620268210001",
      process: null,
    });
    processFindFirst.mockResolvedValue(null);
    await expect(
      resolveIaText({ task: "resumo_publicacao", publicationId: 7 }, "t"),
    ).resolves.toBe("Intime-se.");
  });
});
