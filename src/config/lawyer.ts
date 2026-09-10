/**
 * Dados de contato usados nos e-mails transacionais de agendamento (booking
 * público, confirmação do painel, notificação da agenda) — ex.: "Seu
 * atendimento com {name} foi confirmado", link do WhatsApp, assinatura com
 * a OAB.
 *
 * DECOUPLE-SEC-02/TENANT-01 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md)
 * — antes hardcoded com os dados pessoais reais da Karine Paulino (nome,
 * telefone, WhatsApp, OAB), usados incondicionalmente para QUALQUER
 * tenant/advogado. Não há hoje um campo por usuário para WhatsApp/OAB no
 * schema (só `User.phone`; ver docs/legispro/decoupling/DATABASE_SITE_REVIEW.md)
 * — por isso o valor vem de configuração de ambiente do operador da
 * plataforma, nunca de uma identidade pessoal fixa. Ausente, cada campo fica
 * vazio: os templates abaixo já tratam string vazia sem quebrar (linha
 * simplesmente sai sem aquele dado), nunca substituem pelo dado de outra
 * pessoa.
 */

function lawyerEnv(name: string): string {
  return process.env[`LAWYER_${name}`]?.trim() || "";
}

export const LAWYER_CONFIG = {
  name: lawyerEnv("NAME"),
  phone: lawyerEnv("PHONE"),
  whatsapp: lawyerEnv("WHATSAPP"),
  oabNumber: lawyerEnv("OAB_NUMBER"),
} as const;
