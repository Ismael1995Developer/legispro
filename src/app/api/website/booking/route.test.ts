import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-004/BUG-024 — o advogado do agendamento tem que ser resolvido no
 * SERVIDOR (por id, contra o banco), nunca a partir de nome/e-mail vindos
 * do payload. Sem isso, um cliente da API podia informar seu próprio
 * e-mail como "advogado" e recebê-lo de volta com CPF/telefone/descrição
 * do caso de outra pessoa.
 */

const prismaMock = vi.hoisted(() => ({
  booking: { create: vi.fn() },
  user: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

vi.mock("@/lib/crm/lead-repository", () => ({
  linkLeadConversion: vi.fn().mockResolvedValue(undefined),
}));

const sendMailMock = vi.hoisted(() => vi.fn().mockResolvedValue({}));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: sendMailMock })) },
}));

const { POST } = await import("./route");

const REAL_LAWYER = {
  id: 7,
  name: "Dra. Real",
  email: "dra.real@escritorio.com",
};

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/website/booking", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    client: {
      name: "Cliente Teste",
      email: "cliente@teste.com",
      phone: "51999999999",
    },
    lawyer: { id: REAL_LAWYER.id },
    appointment: { date: "2026-10-10", time: "10:00" },
    lgpdConsent: true,
    ...overrides,
  };
}

describe("POST /api/website/booking", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SMTP_HOST = "smtp.test.com";
    process.env.SMTP_USER = "user@test.com";
    process.env.SMTP_PASS = "senha-de-teste";
    prismaMock.booking.create.mockResolvedValue({ id: 1, status: "NOVO" });
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("resolve o advogado pelo id no banco e usa o e-mail REAL como destinatário — payload não pode injetar outro e-mail", async () => {
    prismaMock.user.findFirst.mockResolvedValue(REAL_LAWYER);

    // Payload tenta injetar nome/e-mail arbitrários junto do id — devem ser
    // ignorados: só `lawyer.id` é lido pela rota.
    const body = validPayload() as Record<string, unknown>;
    (body.lawyer as Record<string, unknown>).name = "Atacante";
    (body.lawyer as Record<string, unknown>).email = "atacante@evil.com";

    const res = await POST(makeRequest(body));
    expect(res.status).toBe(201);

    expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
      where: { id: REAL_LAWYER.id, active: true, bookable: true },
      select: { id: true, name: true, email: true },
    });

    // Persistiu o snapshot com o valor REAL do banco, não o do payload.
    const createArgs = prismaMock.booking.create.mock.calls[0][0];
    expect(createArgs.data.lawyerName).toBe(REAL_LAWYER.name);
    expect(createArgs.data.lawyerEmail).toBe(REAL_LAWYER.email);

    // O e-mail interno foi para o advogado REAL — nunca para o atacante.
    expect(sendMailMock).toHaveBeenCalled();
    const adminMail = sendMailMock.mock.calls[0][0];
    expect(adminMail.to).toContain(REAL_LAWYER.email);
    expect(adminMail.to).not.toContain("atacante@evil.com");
  });

  it("rejeita quando o id não corresponde a um advogado ativo/agendável — nenhum booking nem e-mail é criado", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const res = await POST(makeRequest(validPayload({ lawyer: { id: 999 } })));
    expect(res.status).toBe(400);
    expect(prismaMock.booking.create).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("rejeita quando nenhum lawyer.id é enviado — nem chega a consultar o banco", async () => {
    const res = await POST(makeRequest(validPayload({ lawyer: {} })));
    expect(res.status).toBe(400);
    expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.booking.create).not.toHaveBeenCalled();
  });
});
