import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

// Configuração do transporter SMTP
function createTransporter() {
  // Remover espaços em branco das variáveis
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

// Interface para os dados do formulário de contato
interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  lgpdConsent: boolean;
  marketingConsent?: boolean;
}

export async function POST(request: NextRequest) {
  try {
    // Debug: Log das variáveis de ambiente (sem mostrar valores sensíveis)
    console.log("🔍 Verificando variáveis SMTP...");
    console.log(
      "SMTP_HOST:",
      process.env.SMTP_HOST
        ? `✅ Configurado (${process.env.SMTP_HOST})`
        : "❌ Não configurado",
    );
    console.log(
      "SMTP_USER:",
      process.env.SMTP_USER
        ? `✅ Configurado (${process.env.SMTP_USER})`
        : "❌ Não configurado",
    );
    console.log(
      "SMTP_PASSWORD/SMTP_PASS:",
      process.env.SMTP_PASSWORD || process.env.SMTP_PASS
        ? "✅ Configurado (***)"
        : "❌ Não configurado",
    );
    console.log(
      "EMAIL_ADMIN:",
      process.env.EMAIL_ADMIN
        ? `✅ Configurado (${process.env.EMAIL_ADMIN})`
        : "❌ Não configurado",
    );
    console.log("SMTP_PORT:", process.env.SMTP_PORT || "Usando padrão 465");
    console.log(
      "SMTP_SECURE:",
      process.env.SMTP_SECURE || "Usando padrão true",
    );
    console.log("NODE_ENV:", process.env.NODE_ENV);

    // Verificar se as variáveis de ambiente estão configuradas
    // Remover espaços em branco e verificar se não estão vazias
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPassword =
      process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
    const smtpToEmail = process.env.EMAIL_ADMIN?.trim();

    const missingVars: string[] = [];
    if (!smtpHost) missingVars.push("SMTP_HOST");
    if (!smtpUser) missingVars.push("SMTP_USER");
    if (!smtpPassword) missingVars.push("SMTP_PASSWORD (ou SMTP_PASS)");
    if (!smtpToEmail) missingVars.push("EMAIL_ADMIN");

    if (missingVars.length > 0) {
      console.error(
        "❌ Variáveis de ambiente SMTP não configuradas:",
        missingVars.join(", "),
      );
      console.error("💡 Dicas:");
      console.error(
        "   1. Certifique-se de que o arquivo .env.local existe na raiz do projeto",
      );
      console.error(
        "   2. Verifique se não há espaços extras ou aspas nas variáveis",
      );
      console.error(
        "   3. REINICIE o servidor de desenvolvimento (Ctrl+C e depois npm run dev)",
      );
      console.error(
        "   4. As variáveis devem estar no formato: SMTP_HOST=smtp.gmail.com (sem espaços ao redor do =)",
      );
      return NextResponse.json(
        {
          success: false,
          message:
            "Configuração de email não encontrada. Por favor, configure as variáveis de ambiente SMTP e reinicie o servidor.",
          error: "SMTP_NOT_CONFIGURED",
          missingVars: missingVars,
        },
        { status: 500 },
      );
    }

    // Parse dos dados
    const data: ContactFormData = await request.json();

    // Validação básica
    if (!data.name || !data.email || !data.subject || !data.message) {
      return NextResponse.json(
        {
          success: false,
          message: "Campos obrigatórios não preenchidos",
          error: "MISSING_FIELDS",
        },
        { status: 400 },
      );
    }

    // Validar email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Email inválido",
          error: "INVALID_EMAIL",
        },
        { status: 400 },
      );
    }

    // Validar telefone (deve ter pelo menos 10 dígitos)
    if (data.phone) {
      const phoneDigits = data.phone.replace(/\D/g, "");
      if (phoneDigits.length < 10) {
        return NextResponse.json(
          {
            success: false,
            message: "Telefone inválido. Deve ter pelo menos 10 dígitos",
            error: "INVALID_PHONE",
          },
          { status: 400 },
        );
      }
    }

    // Verificar consentimento LGPD
    if (!data.lgpdConsent) {
      return NextResponse.json(
        {
          success: false,
          message: "É necessário concordar com o tratamento dos dados pessoais",
          error: "LGPD_CONSENT_REQUIRED",
        },
        { status: 400 },
      );
    }

    // Criar transporter
    const transporter = createTransporter();

    // Configurar email para o destinatário
    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME || process.env.EMAIL_FROM_NAME || "Site Karine Paulino"}" <${process.env.SMTP_FROM_EMAIL || process.env.EMAIL_FROM || process.env.SMTP_USER}>`,
      to: smtpToEmail,
      replyTo: data.email,
      subject: `Nova mensagem de contato: ${data.subject}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #2B1208; color: white; padding: 20px; text-align: center; }
            .content { background-color: #f9f9f9; padding: 20px; margin-top: 20px; }
            .field { margin-bottom: 15px; }
            .label { font-weight: bold; color: #2B1208; }
            .value { margin-top: 5px; padding: 10px; background-color: white; border-left: 3px solid #2B1208; }
            .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Nova Mensagem de Contato</h1>
            </div>
            <div class="content">
              <div class="field">
                <div class="label">Nome:</div>
                <div class="value">${data.name}</div>
              </div>
              <div class="field">
                <div class="label">Email:</div>
                <div class="value">${data.email}</div>
              </div>
              <div class="field">
                <div class="label">Telefone:</div>
                <div class="value">${data.phone || "Não informado"}</div>
              </div>
              <div class="field">
                <div class="label">Assunto:</div>
                <div class="value">${data.subject}</div>
              </div>
              <div class="field">
                <div class="label">Mensagem:</div>
                <div class="value">${data.message.replace(/\n/g, "<br>")}</div>
              </div>
              <div class="field">
                <div class="label">Consentimento Marketing:</div>
                <div class="value">${data.marketingConsent ? "Sim" : "Não"}</div>
              </div>
            </div>
            <div class="footer">
              <p>Esta mensagem foi enviada através do formulário de contato do site.</p>
              <p>Data: ${new Date().toLocaleString("pt-BR")}</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
Nova mensagem de contato

Nome: ${data.name}
Email: ${data.email}
Telefone: ${data.phone || "Não informado"}
Assunto: ${data.subject}

Mensagem:
${data.message}

Consentimento Marketing: ${data.marketingConsent ? "Sim" : "Não"}

Data: ${new Date().toLocaleString("pt-BR")}
      `,
    };

    // Enviar email
    await transporter.sendMail(mailOptions);

    console.log(
      "✅ Email enviado com sucesso para:",
      smtpToEmail,
    );

    return NextResponse.json(
      {
        success: true,
        message:
          "Mensagem enviada com sucesso! Entraremos em contato em breve.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("❌ Erro ao enviar email:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao enviar mensagem. Tente novamente mais tarde.",
        error: error instanceof Error ? error.message : "Erro desconhecido",
      },
      { status: 500 },
    );
  }
}

// Endpoint para verificar status da API
export async function GET() {
  const passwordConfigured = !!(
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim()
  );
  const fromEmail =
    process.env.SMTP_FROM_EMAIL?.trim() || process.env.EMAIL_FROM?.trim();
  const fromName =
    process.env.SMTP_FROM_NAME?.trim() || process.env.EMAIL_FROM_NAME?.trim();

  const smtpConfig = {
    SMTP_HOST: !!process.env.SMTP_HOST,
    SMTP_USER: !!process.env.SMTP_USER,
    SMTP_PASSWORD: passwordConfigured,
    SMTP_PASS: !!process.env.SMTP_PASS,
    EMAIL_FROM: !!fromEmail,
    EMAIL_FROM_NAME: !!fromName,
    EMAIL_ADMIN: !!process.env.EMAIL_ADMIN,
    SMTP_PORT: process.env.SMTP_PORT || "465 (padrão)",
    SMTP_SECURE: process.env.SMTP_SECURE || "true (padrão)",
  };

  const allConfigured = Object.values(smtpConfig).every(
    (val) => val === true || typeof val === "string",
  );

  return NextResponse.json({
    success: true,
    message: "API de contato funcionando",
    version: "1.0.0",
    smtpConfigured: allConfigured,
    smtpConfig: smtpConfig,
    nodeEnv: process.env.NODE_ENV,
  });
}
