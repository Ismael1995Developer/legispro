/**
 * Transporter SMTP compartilhado (Hostinger) — centraliza a configuração antes
 * duplicada nos formulários de contato/agendamento. Uso restrito ao servidor.
 *
 * Todas as funções são best-effort: se o SMTP não estiver configurado,
 * `getTransporter()` devolve `null` e o chamador segue sem quebrar o fluxo.
 */

import nodemailer, { type Transporter } from "nodemailer";

/** Cópia interna que sempre recebe notificações do escritório. */
export const OFFICE_EMAIL =
  process.env.BOOKING_NOTIFY_EMAIL?.trim() || "advkarinecorreia@gmail.com";

interface SmtpConfig {
  host: string;
  user: string;
  password: string;
  port: number;
  secure: boolean;
  fromName: string;
}

function readSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  if (!host || !user || !password) return null;

  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;
  const fromName =
    process.env.EMAIL_FROM_NAME?.trim() || "Karine Paulino Advocacia";
  return { host, user, password, port, secure, fromName };
}

/** Transporter pronto + cabeçalho `from`, ou `null` se o SMTP não está setado. */
export function getMailer(): { transporter: Transporter; from: string } | null {
  const cfg = readSmtpConfig();
  if (!cfg) return null;
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.password },
  });
  return { transporter, from: `"${cfg.fromName}" <${cfg.user}>` };
}

/** Escapa HTML para interpolar valores do usuário em templates de e-mail. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
