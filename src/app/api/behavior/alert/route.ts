/**
 * API endpoint para disparo de alerta de lead quente
 * Envia email para advkarinecorreia@gmail.com
 */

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

interface AlertRequest {
  userId: string;
  classification: "cold" | "warm" | "hot";
  score: number;
  probability: number;
  inferredLegalType?: string | null;
  name?: string;
  email?: string;
  phone?: string;
  visits: Array<{
    page: string;
    timeOnPage: number;
    scrollDepth: number;
    clicks: number;
    timestamp: number;
  }>;
  interactions: {
    calculatorUsed: boolean;
    assistantUsed: boolean;
    whatsappClicks: number;
    schedulingClicks: number;
    newsletter: boolean;
  };
  whatsappOrigins: string[];
  schedulingOrigins: string[];
  timestamp: number;
}

type SmtpError = Error & {
  code?: string;
  command?: string;
  responseCode?: number;
};

const RATE_LIMIT = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const RATE_LIMIT_MAX = 3; // 3 alertas por janela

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
    const smtpToEmail = LAWYER_CONFIG.email;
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
              location: "behavior/alert/route.ts:smtp_env_check",
              message: "Rota de alerta sem configuração SMTP completa",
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
          message: "Configuração de email não encontrada",
          error: "SMTP_NOT_CONFIGURED",
          missingVars: missingVars,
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
    const body: AlertRequest = await request.json();

    if (!body.userId || body.classification !== "hot") {
      return NextResponse.json(
        {
          success: false,
          message: "Apenas leads quentes geram alertas",
          error: "INVALID_CLASSIFICATION",
        },
        { status: 400 },
      );
    }

    // Criar transporter
    const transporter = createTransporter();

    // Preparar dados para o email
    const safeName = escapeHtml(body.name || "Não informado");
    const safeEmail = escapeHtml(body.email || "Não informado");
    const safePhone = escapeHtml(body.phone || "Não informado");
    const safeLegalType = escapeHtml(
      body.inferredLegalType || "Não identificado",
    );
    const safeScore = body.score;
    const safeProbability = body.probability.toFixed(1);

    // Resumo de visitas
    const visitsSummary = body.visits
      .map(
        (v) =>
          `${escapeHtml(v.page)} (${v.timeOnPage}s, scroll: ${v.scrollDepth}%)`,
      )
      .join("\n");

    // Assunto do email
    const subject = `🔥 [LEAD QUENTE] ${safeName} - Score: ${safeScore}/100`;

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
    .highlight { background-color: #fff3cd; padding: 10px; border-left: 4px solid #ffc107; margin: 10px 0; }
    .score-badge { display: inline-block; background-color: #28a745; color: white; padding: 5px 15px; border-radius: 20px; font-weight: bold; }
    .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; border-radius: 0 0 8px 8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🔥 Lead Quente Detectado</h1>
    </div>
    <div class="content">
      <div class="highlight">
        <strong>⚠️ ATENÇÃO:</strong> Este lead atingiu score de <span class="score-badge">${safeScore}/100</span> e foi classificado como <strong>QUENTE</strong>.
      </div>

      <div class="section">
        <div class="section-title">📋 Informações do Lead</div>
        <div class="field">
          <span class="field-label">Nome:</span>
          <span class="field-value">${safeName}</span>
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
          <span class="field-label">Tipo de Direito Provável:</span>
          <span class="field-value">${safeLegalType}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">📊 Análise Comportamental</div>
        <div class="field">
          <span class="field-label">Score Total:</span>
          <span class="field-value"><span class="score-badge">${safeScore}/100</span></span>
        </div>
        <div class="field">
          <span class="field-label">Probabilidade de Conversão:</span>
          <span class="field-value"><strong>${safeProbability}%</strong></span>
        </div>
        <div class="field">
          <span class="field-label">Cliques WhatsApp:</span>
          <span class="field-value">${body.interactions.whatsappClicks}</span>
        </div>
        <div class="field">
          <span class="field-label">Cliques Agendamento:</span>
          <span class="field-value">${body.interactions.schedulingClicks}</span>
        </div>
        <div class="field">
          <span class="field-label">Calculadora Usada:</span>
          <span class="field-value">${body.interactions.calculatorUsed ? "Sim" : "Não"}</span>
        </div>
        <div class="field">
          <span class="field-label">Assistente Virtual Usado:</span>
          <span class="field-value">${body.interactions.assistantUsed ? "Sim" : "Não"}</span>
        </div>
        <div class="field">
          <span class="field-label">Newsletter:</span>
          <span class="field-value">${body.interactions.newsletter ? "Sim" : "Não"}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">📍 Origens de Interação</div>
        <div class="field">
          <span class="field-label">Origem WhatsApp:</span>
          <span class="field-value">${body.whatsappOrigins.length > 0 ? body.whatsappOrigins.map((o) => escapeHtml(o)).join(", ") : "Nenhuma"}</span>
        </div>
        <div class="field">
          <span class="field-label">Origem Agendamento:</span>
          <span class="field-value">${body.schedulingOrigins.length > 0 ? body.schedulingOrigins.map((o) => escapeHtml(o)).join(", ") : "Nenhuma"}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">📄 Últimas Visitas</div>
        <div style="white-space: pre-wrap; font-family: monospace; background: #f5f5f5; padding: 10px; border-radius: 4px;">${visitsSummary || "Nenhuma visita registrada"}</div>
      </div>

      <div class="section">
        <div class="section-title">⏰ Timestamp</div>
        <div class="field-value">
          ${new Date(body.timestamp).toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo",
            dateStyle: "full",
            timeStyle: "long",
          })}
        </div>
      </div>
    </div>
    <div class="footer">
      <p>Este é um e-mail automático gerado pelo Sistema de Inteligência Comportamental.</p>
      <p>Dra. Karine Paulino - OAB/RS ${LAWYER_CONFIG.oabNumber}</p>
    </div>
  </div>
</body>
</html>
`;

    // Corpo do email (texto)
    const adminText = `
🔥 LEAD QUENTE DETECTADO

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
INFORMAÇÕES DO LEAD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nome: ${body.name || "Não informado"}
Email: ${body.email || "Não informado"}
Telefone: ${body.phone || "Não informado"}
Tipo de Direito Provável: ${body.inferredLegalType || "Não identificado"}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ANÁLISE COMPORTAMENTAL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Score Total: ${body.score}/100
Probabilidade de Conversão: ${safeProbability}%
Cliques WhatsApp: ${body.interactions.whatsappClicks}
Cliques Agendamento: ${body.interactions.schedulingClicks}
Calculadora Usada: ${body.interactions.calculatorUsed ? "Sim" : "Não"}
Assistente Virtual Usado: ${body.interactions.assistantUsed ? "Sim" : "Não"}
Newsletter: ${body.interactions.newsletter ? "Sim" : "Não"}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ORIGENS DE INTERAÇÃO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Origem WhatsApp: ${body.whatsappOrigins.join(", ") || "Nenhuma"}
Origem Agendamento: ${body.schedulingOrigins.join(", ") || "Nenhuma"}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ÚLTIMAS VISITAS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${visitsSummary || "Nenhuma visita registrada"}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TIMESTAMP
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${new Date(body.timestamp).toLocaleString("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "full",
  timeStyle: "long",
})}
`;

    // Configurar remetente
    const fromEmail = smtpUser;
    const fromName = LAWYER_CONFIG.name;

    // Enviar email
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: smtpToEmail,
      subject: subject,
      text: adminText,
      html: adminHtml,
    });

    console.log(
      "✅ Alerta de lead quente enviado com sucesso para:",
      smtpToEmail,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Alerta enviado com sucesso!",
      },
      { status: 200 },
    );
  } catch (error) {
    const smtpError = error as SmtpError;
    console.error("❌ ERRO ao enviar alerta de lead quente:", {
      name: smtpError?.name,
      message: smtpError?.message,
      code: smtpError?.code,
      command: smtpError?.command,
      responseCode: smtpError?.responseCode,
    });

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao enviar alerta",
        error: smtpError?.message || "Erro desconhecido",
        errorCode: smtpError?.code || null,
      },
      { status: 500 },
    );
  }
}
