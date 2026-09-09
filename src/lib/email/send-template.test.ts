import { describe, expect, it, vi, beforeEach } from "vitest";
import { sendTemplatedEmail } from "./send-template";
import { ReminderEmail } from "./templates/reminder";

// Nunca um envio real — mocka o transporter inteiro. `sendMail` é um spy
// que só registra a chamada, nunca fala com um servidor SMTP de verdade.
const sendMailMock = vi.fn();

vi.mock("./mailer", () => ({
  getMailer: vi.fn(),
}));

import { getMailer } from "./mailer";

const template = () =>
  ReminderEmail({
    recipientName: "Ana",
    title: "Audiência",
    whenLabel: "Amanhã",
    detailUrl: "https://example.com",
  });

describe("sendTemplatedEmail — SMTP não configurado", () => {
  beforeEach(() => {
    vi.mocked(getMailer).mockReturnValue(null);
  });

  it("devolve sent:false sem lançar exceção", async () => {
    const result = await sendTemplatedEmail({
      to: "destino@example.com",
      subject: "Assunto",
      template: template(),
    });
    expect(result).toEqual({
      sent: false,
      reason: "smtp-not-configured",
    });
  });
});

describe("sendTemplatedEmail — SMTP configurado (mock, nenhum envio real)", () => {
  beforeEach(() => {
    sendMailMock.mockReset();
    sendMailMock.mockResolvedValue({ messageId: "msg-123" });
    vi.mocked(getMailer).mockReturnValue({
      transporter: { sendMail: sendMailMock } as never,
      from: '"LegisPro" <no-reply@example.com>',
    });
  });

  it("chama sendMail com html, text e assunto — nunca com o objeto React cru", async () => {
    const result = await sendTemplatedEmail({
      to: "destino@example.com",
      subject: "Lembrete: Audiência",
      template: template(),
    });

    expect(result).toEqual({ sent: true, messageId: "msg-123" });
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const call = sendMailMock.mock.calls[0][0];
    expect(call.to).toBe("destino@example.com");
    expect(call.subject).toBe("Lembrete: Audiência");
    expect(typeof call.html).toBe("string");
    expect(call.html).toContain("Audiência");
    expect(typeof call.text).toBe("string");
    expect(call.text).not.toContain("<");
  });

  it("propaga bcc quando informado", async () => {
    await sendTemplatedEmail({
      to: "destino@example.com",
      subject: "Assunto",
      template: template(),
      bcc: "copia-interna@example.com",
    });
    expect(sendMailMock.mock.calls[0][0].bcc).toBe("copia-interna@example.com");
  });

  it("nunca lança quando o transporter falha — devolve sent:false", async () => {
    sendMailMock.mockRejectedValueOnce(new Error("conexão recusada"));
    const result = await sendTemplatedEmail({
      to: "destino@example.com",
      subject: "Assunto",
      template: template(),
    });
    expect(result).toEqual({ sent: false, reason: "send-failed" });
  });
});
