/**
 * Envio de e-mail templated (OSS-A4) — última camada, depois de
 * template (`templates/`) e renderização (`render.ts`). Usa o MESMO
 * transporter SMTP já existente (`mailer.ts`) — não duplica configuração,
 * não substitui nada do fluxo atual de forma destrutiva.
 *
 * Best-effort, igual ao resto do módulo de e-mail: se o SMTP não estiver
 * configurado, devolve `{ sent: false, reason: "smtp-not-configured" }`
 * em vez de lançar — quem chama decide se isso é fatal para o fluxo dele.
 */
import type { ReactElement } from "react";
import { getMailer } from "./mailer";
import { renderEmailTemplate } from "./render";
import { createLogger } from "@/lib/logging/logger";

const emailLogger = createLogger({ route: "send-template" });

export interface SendTemplatedEmailInput {
  to: string;
  subject: string;
  template: ReactElement;
  /** Cópia interna opcional (nunca usado para vazar destinatário externo). */
  bcc?: string;
}

export type SendTemplatedEmailResult =
  | { sent: true; messageId: string }
  | { sent: false; reason: "smtp-not-configured" | "send-failed" };

export async function sendTemplatedEmail(
  input: SendTemplatedEmailInput,
): Promise<SendTemplatedEmailResult> {
  const mailer = getMailer();
  if (!mailer) {
    emailLogger.warn("SMTP não configurado — e-mail não enviado", {
      subject: input.subject,
    });
    return { sent: false, reason: "smtp-not-configured" };
  }

  const { html, text } = await renderEmailTemplate(input.template);

  try {
    const info = await mailer.transporter.sendMail({
      from: mailer.from,
      to: input.to,
      bcc: input.bcc,
      subject: input.subject,
      html,
      text,
    });
    emailLogger.info("e-mail enviado", { subject: input.subject });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    emailLogger.error("falha ao enviar e-mail", {
      err,
      subject: input.subject,
    });
    return { sent: false, reason: "send-failed" };
  }
}
