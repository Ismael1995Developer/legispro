import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { LAWYER_CONFIG } from "@/config/lawyer";

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function sanitizeEmailHeader(input: string) {
  return input.replace(/[\r\n]+/g, " ").trim();
}

// Configuração do transporter SMTP
function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;

  return nodemailer.createTransport({
    host: host,
    port: port,
    secure: secure,
    auth: {
      user: user,
      pass: password,
    },
  });
}

// Interface para os dados do lead
interface LeadData {
  name: string;
  email: string;
  phone: string;
  area: string;
  subArea?: string;
  situation?: string;
  context: string;
  intention: "appointment" | "doubt";
  appointmentType?: "online" | "presencial";
  appointmentPeriod?: "manha" | "tarde" | "noite";
  leadStatus: "qualified" | "warm" | "cold";
  tags: string[];
  abTestGroup?: "A" | "B";
  linkShownBefore?: boolean;
  appointmentLink?: string;
  linkClicked?: boolean;
  userBehavior?: {
    visitedServices: string[];
    mostVisitedServices: Array<{ serviceId: string; count: number }>;
    lastVisitedPage?: string;
  };
}

interface VirtualSecretaryRequest {
  leadData: LeadData;
  trackingCode?: string;
}

const RATE_LIMIT = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const RATE_LIMIT_MAX = 5; // 5 envios por janela

function getClientIp(request: NextRequest) {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(ip: string) {
  const now = Date.now();
  const timestamps = RATE_LIMIT.get(ip) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  RATE_LIMIT.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

export async function POST(request: NextRequest) {
  try {
    const shouldSendAgentLog = process.env.NODE_ENV === "development";

    // Verificar variáveis de ambiente SMTP
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPassword =
      process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
    const smtpToEmail = LAWYER_CONFIG.email; // advkarinecorreia@gmail.com

    const missingVars: string[] = [];
    if (!smtpHost) missingVars.push("SMTP_HOST");
    if (!smtpUser) missingVars.push("SMTP_USER");
    if (!smtpPassword) missingVars.push("SMTP_PASSWORD (ou SMTP_PASS)");

    if (missingVars.length > 0) {
      // #region agent log
      if (shouldSendAgentLog) {
        fetch(
          "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              runId: "pre-fix-1",
              hypothesisId: "H1",
              location: "virtual-secretary/route.ts:smtp_env_check",
              message:
                "Rota da secretária virtual sem configuração SMTP completa",
              data: {
                hasHost: Boolean(smtpHost),
                hasUser: Boolean(smtpUser),
                hasPassword: Boolean(smtpPassword),
                missingVarsCount: missingVars.length,
              },
              timestamp: Date.now(),
            }),
          },
        ).catch(() => {});
      }
      // #endregion

      console.error(
        "❌ Variáveis de ambiente SMTP não configuradas:",
        missingVars.join(", "),
      );
      return NextResponse.json(
        {
          success: false,
          message:
            "Configuração de email não encontrada. Por favor, configure as variáveis de ambiente SMTP e reinicie o servidor.",
          error: "SMTP_NOT_CONFIGURED",
        },
        { status: 500 },
      );
    }

    // Rate limiting
    const clientIp = getClientIp(request);
    if (isRateLimited(clientIp)) {
      return NextResponse.json(
        {
          success: false,
          message: "Muitas requisições. Por favor, tente novamente mais tarde.",
          error: "RATE_LIMIT_EXCEEDED",
        },
        { status: 429 },
      );
    }

    // Parse do body
    const body: VirtualSecretaryRequest = await request.json();
    const { leadData } = body;
    const trackingCodeRaw =
      typeof body.trackingCode === "string" && body.trackingCode.trim()
        ? body.trackingCode.trim()
        : "não informado";

    if (!leadData || !leadData.name || !leadData.email) {
      return NextResponse.json(
        {
          success: false,
          message: "Dados do lead incompletos",
          error: "INVALID_DATA",
        },
        { status: 400 },
      );
    }

    // Criar transporter
    const transporter = createTransporter();

    // Preparar dados para o email
    const safeName = escapeHtml(leadData.name);
    const safeEmail = escapeHtml(leadData.email);
    const safePhone = escapeHtml(leadData.phone || "Não informado");
    const safeTrackingCode = escapeHtml(trackingCodeRaw);
    const trackingCodeForHeader = sanitizeEmailHeader(trackingCodeRaw);
    const safeArea = escapeHtml(leadData.area || "Não informado");
    const safeSubArea = escapeHtml(leadData.subArea || "Não informado");
    const safeSituation = escapeHtml(leadData.situation || "Não informado");
    const safeContext = escapeHtml(leadData.context || "Não informado");
    const safeIntention =
      leadData.intention === "appointment" ? "Agendamento" : "Dúvida";
    const safeAppointmentType = leadData.appointmentType
      ? leadData.appointmentType === "online"
        ? "Online"
        : "Presencial"
      : "Não informado";
    const safePeriod = leadData.appointmentPeriod
      ? leadData.appointmentPeriod === "manha"
        ? "Manhã"
        : leadData.appointmentPeriod === "tarde"
          ? "Tarde"
          : "Noite"
      : "Não informado";
    const safeLeadStatus =
      leadData.leadStatus === "qualified"
        ? "Lead Qualificado"
        : leadData.leadStatus === "warm"
          ? "Lead Morno"
          : "Lead Frio";
    const safeTags = leadData.tags.join(", ") || "Nenhuma";
    const safeABGroup = leadData.abTestGroup || "Não definido";
    const safeLinkShownBefore = leadData.linkShownBefore ? "Sim" : "Não";
    const safeLinkClicked = leadData.linkClicked ? "Sim" : "Não";

    // Preparar informações de comportamento do usuário
    const userBehavior = leadData.userBehavior;
    const visitedServices =
      userBehavior?.visitedServices.join(", ") || "Nenhum";
    const mostVisitedServices =
      userBehavior?.mostVisitedServices
        .map((s) => `${s.serviceId} (${s.count}x)`)
        .join(", ") || "Nenhum";
    const lastVisitedPage = userBehavior?.lastVisitedPage || "Não informado";

    // Assunto do email
    const subject = `[Lead ${safeLeadStatus}] [ID: ${trackingCodeForHeader}] ${safeName} - ${safeArea} [A/B: ${safeABGroup}]`;

    // Corpo do email (texto)
    const adminText = `
NOVO LEAD DA SECRETÁRIA VIRTUAL

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
INFORMAÇÕES DO LEAD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nome: ${safeName}
Código de Rastreio: ${safeTrackingCode}
Email: ${safeEmail}
Telefone: ${safePhone}

Área: ${safeArea}
Sub-área: ${safeSubArea}
Situação: ${safeSituation}

Contexto:
${safeContext}

Intenção: ${safeIntention}
Status: ${safeLeadStatus}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PREFERÊNCIAS DE AGENDAMENTO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Tipo de Atendimento: ${safeAppointmentType}
Período Preferido: ${safePeriod}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TESTE A/B
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Grupo: ${safeABGroup}
Link mostrado antes de coletar dados: ${safeLinkShownBefore}
Link clicado: ${safeLinkClicked}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TAGS AUTOMÁTICAS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${safeTags}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COMPORTAMENTO DO USUÁRIO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Serviços Visitados: ${visitedServices}
Serviços Mais Visitados: ${mostVisitedServices}
Última Página Visitada: ${lastVisitedPage}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TIMESTAMP
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${new Date().toLocaleString("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "full",
  timeStyle: "long",
})}
`;

    // Corpo do email (HTML)
    const adminHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 700px; margin: 0 auto; padding: 20px; }
    .header { background-color: #8B0000; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
    .section { margin-top: 20px; padding: 15px; background: #fff; border-left: 4px solid #8B0000; margin-bottom: 15px; }
    .section-title { font-weight: bold; color: #8B0000; margin-bottom: 10px; font-size: 16px; }
    .field { margin-bottom: 8px; }
    .field-label { font-weight: bold; color: #555; }
    .field-value { color: #333; margin-left: 10px; }
    .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
    .tag { background-color: #8B0000; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
    .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; border-radius: 0 0 8px 8px; }
    .highlight { background-color: #fff3cd; padding: 10px; border-left: 4px solid #ffc107; margin: 10px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎯 Novo Lead da Secretária Virtual</h1>
    </div>
    <div class="content">
      <div class="section">
        <div class="section-title">📋 Informações do Lead</div>
        <div class="field">
          <span class="field-label">Nome:</span>
          <span class="field-value">${safeName}</span>
        </div>
        <div class="field">
          <span class="field-label">Código de Rastreio:</span>
          <span class="field-value">${safeTrackingCode}</span>
        </div>
        <div class="field">
          <span class="field-label">Email:</span>
          <span class="field-value">${safeEmail}</span>
        </div>
        <div class="field">
          <span class="field-label">Telefone:</span>
          <span class="field-value">${safePhone}</span>
        </div>
        <div class="field">
          <span class="field-label">Área:</span>
          <span class="field-value">${safeArea}</span>
        </div>
        <div class="field">
          <span class="field-label">Sub-área:</span>
          <span class="field-value">${safeSubArea}</span>
        </div>
        <div class="field">
          <span class="field-label">Situação:</span>
          <span class="field-value">${safeSituation}</span>
        </div>
        <div class="field">
          <span class="field-label">Contexto:</span>
          <div class="field-value" style="margin-top: 5px; padding: 10px; background: #f5f5f5; border-radius: 4px; white-space: pre-wrap;">${safeContext}</div>
        </div>
        <div class="field">
          <span class="field-label">Intenção:</span>
          <span class="field-value">${safeIntention}</span>
        </div>
        <div class="field">
          <span class="field-label">Status:</span>
          <span class="field-value" style="font-weight: bold; color: ${leadData.leadStatus === "qualified" ? "#28a745" : leadData.leadStatus === "warm" ? "#ffc107" : "#6c757d"};">${safeLeadStatus}</span>
        </div>
      </div>

      ${
        leadData.intention === "appointment"
          ? `
      <div class="section">
        <div class="section-title">📅 Preferências de Agendamento</div>
        <div class="field">
          <span class="field-label">Tipo de Atendimento:</span>
          <span class="field-value">${safeAppointmentType}</span>
        </div>
        <div class="field">
          <span class="field-label">Período Preferido:</span>
          <span class="field-value">${safePeriod}</span>
        </div>
      </div>
      `
          : ""
      }

      <div class="section">
        <div class="section-title">🧪 Teste A/B</div>
        <div class="field">
          <span class="field-label">Grupo:</span>
          <span class="field-value" style="font-weight: bold; color: ${leadData.abTestGroup === "A" ? "#007bff" : "#28a745"};">${safeABGroup}</span>
        </div>
        <div class="field">
          <span class="field-label">Link mostrado antes de coletar dados:</span>
          <span class="field-value">${safeLinkShownBefore}</span>
        </div>
        <div class="field">
          <span class="field-label">Link clicado:</span>
          <span class="field-value">${safeLinkClicked}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">🏷️ Tags Automáticas</div>
        <div class="tags">
          ${leadData.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}
        </div>
      </div>

      <div class="section">
        <div class="section-title">📊 Comportamento do Usuário</div>
        <div class="field">
          <span class="field-label">Serviços Visitados:</span>
          <span class="field-value">${visitedServices}</span>
        </div>
        <div class="field">
          <span class="field-label">Serviços Mais Visitados:</span>
          <span class="field-value">${mostVisitedServices}</span>
        </div>
        <div class="field">
          <span class="field-label">Última Página Visitada:</span>
          <span class="field-value">${lastVisitedPage}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">⏰ Timestamp</div>
        <div class="field-value">
          ${new Date().toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo",
            dateStyle: "full",
            timeStyle: "long",
          })}
        </div>
      </div>
    </div>
    <div class="footer">
      <p>Este é um e-mail automático gerado pela Secretária Virtual do site.</p>
      <p>Dra. Karine Paulino - OAB/RS ${LAWYER_CONFIG.oabNumber}</p>
    </div>
  </div>
</body>
</html>
`;

    // Configurar remetente (Hostinger-safe)
    const fromEmail = smtpUser;
    const fromName = LAWYER_CONFIG.name;

    // Enviar email para advkarinecorreia@gmail.com
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: smtpToEmail,
      subject: subject,
      text: adminText,
      html: adminHtml,
    });

    console.log("✅ Email de lead enviado com sucesso para:", smtpToEmail);

    return NextResponse.json(
      {
        success: true,
        message: "Lead registrado com sucesso!",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("❌ ERRO ao enviar email do lead:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao registrar lead",
        error:
          error instanceof Error
            ? error.message
            : JSON.stringify(error ?? "Erro desconhecido"),
      },
      { status: 500 },
    );
  }
}
