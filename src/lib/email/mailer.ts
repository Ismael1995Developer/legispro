/**
 * Transporter SMTP compartilhado (Hostinger) — centraliza a configuração antes
 * duplicada nos formulários de contato/agendamento. Uso restrito ao servidor.
 *
 * Todas as funções são best-effort: se o SMTP não estiver configurado,
 * `getTransporter()` devolve `null` e o chamador segue sem quebrar o fluxo.
 */

import nodemailer, { type Transporter } from "nodemailer";

/**
 * Cópia interna que recebe notificações do escritório — SEM fallback:
 * DECOUPLE-SEC-01 encontrou aqui o e-mail pessoal real da Karine Paulino
 * hardcoded como padrão, o que significava que qualquer instalação sem
 * BOOKING_NOTIFY_EMAIL configurado mandava notificações (potencialmente com
 * dados de cliente de outro tenant) para a caixa pessoal dela. Ausente,
 * fica vazio — o chamador (notifyAgendaEvent) trata lista de destinatários
 * vazia como "sem e-mail para enviar", nunca envia para ninguém por engano.
 */
export const OFFICE_EMAIL = process.env.BOOKING_NOTIFY_EMAIL?.trim() || "";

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
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || DEFAULT_FROM_NAME;
  return { host, user, password, port, secure, fromName };
}

/** Nome do remetente quando `EMAIL_FROM_NAME` não está definido. */
export const DEFAULT_FROM_NAME = "LegisPro · LeadForge Digital";

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * Cabeçalho `From` de todos os e-mails do LegisPro.
 *
 * Antes saía como a conta que autentica no SMTP (`SMTP_USER`, o contato@), o
 * que mistura e-mail automático com a caixa de atendimento e pesa no filtro
 * de spam. Agora o endereço é o `EMAIL_FROM` (no-reply@, um alias da mesma
 * conta) e o nome é "LegisPro · LeadForge Digital", como os e-mails da
 * LeadForge que chegam na caixa de entrada. `EMAIL_FROM` pode vir só como
 * endereço ou como `Nome <endereço>`; ausente ou inválido, volta ao
 * `SMTP_USER` para nunca deixar de enviar.
 */
export function mailFrom(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const raw = env.EMAIL_FROM?.trim() ?? "";
  const named = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const address = (named ? named[2] : raw).trim();
  const fromAddress = EMAIL_RE.test(address)
    ? address
    : (env.SMTP_USER?.trim() ?? "");
  const name =
    env.EMAIL_FROM_NAME?.trim() ||
    (named && named[1].trim()) ||
    DEFAULT_FROM_NAME;
  return `"${name.replace(/"/g, "")}" <${fromAddress}>`;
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
  return { transporter, from: mailFrom() };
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
