import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { mailFrom } from "@/lib/email/mailer";
import { prisma } from "@/lib/prisma";
import {
  getClientIp,
  isRateLimited as isRateLimitedCentral,
} from "@/lib/rate-limit";
import { LAWYER_CONFIG } from "@/config/lawyer";
import { linkLeadConversion } from "@/lib/crm/lead-repository";
import {
  ALL_TIME_SLOTS,
  isDateAvailable,
  getBookedSlots,
} from "@/lib/booking/availability";
import {
  PUBLIC_UNAVAILABLE_MESSAGE,
  resolvePublicTenant,
  PublicTenantResolutionError,
} from "@/lib/tenant/public-resolution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cópia fixa que recebe os agendamentos, além do advogado escolhido.
// DECOUPLE-SEC-01: SEM fallback — tinha o e-mail pessoal real da Karine
// Paulino como padrão, o que fazia dados de cliente (nome/telefone/CPF/
// descrição do caso) de QUALQUER tenant sem BOOKING_NOTIFY_EMAIL configurado
// irem parar na caixa pessoal dela. Ausente, fica vazio e é filtrado da
// lista de destinatários abaixo (nunca "" como e-mail de envio).
const FIXED_COPY_EMAIL = process.env.BOOKING_NOTIFY_EMAIL?.trim() || "";

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Transporter SMTP (mesma configuração do formulário de contato — Hostinger).
function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass: password },
  });
}

const URGENCY_LABEL: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

// Rate limit simples por IP (protege o SMTP e o banco contra flood).
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 min
const RATE_LIMIT_MAX = 5;

// SEC-004: IP pelo contrato com o proxy e limitador central (memória com
// teto). Antes, cópia local que confiava no X-Forwarded-For do cliente.
function isRateLimited(ip: string) {
  return isRateLimitedCentral(
    `booking:${ip}`,
    RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX,
  );
}

interface BookingPayload {
  client?: { name?: string; email?: string; phone?: string; cpf?: string };
  // Só o id é aceito — nome/e-mail do advogado são sempre resolvidos no
  // servidor (BUG-004/BUG-024), nunca confiados ao payload do cliente.
  lawyer?: { id?: number };
  area?: string;
  appointment?: {
    date?: string;
    time?: string;
    consultationType?: string;
    urgency?: string;
  };
  caseDescription?: string;
  notes?: string;
  lgpdConsent?: boolean;
  trackingCode?: string;
}

export async function POST(request: NextRequest) {
  try {
    const tenant = await resolvePublicTenant(request);

    if (isRateLimited(getClientIp(request))) {
      return NextResponse.json(
        { success: false, message: "Muitas solicitações. Tente mais tarde." },
        { status: 429 },
      );
    }

    // A5.6: em somente leitura não entra agendamento novo. Os existentes ficam.
    if (tenant.readOnly) {
      return NextResponse.json(
        {
          success: false,
          message: PUBLIC_UNAVAILABLE_MESSAGE,
          error: "BOOKING_UNAVAILABLE",
        },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as BookingPayload;

    // ---- Validação ----
    const errors: string[] = [];
    const name = body.client?.name?.trim() || "";
    const email = body.client?.email?.trim().toLowerCase() || "";
    const phone = (body.client?.phone || "").replace(/\D/g, "");
    const cpf = body.client?.cpf?.trim() || null;

    const lawyerId =
      typeof body.lawyer?.id === "number" ? body.lawyer.id : null;

    const date = body.appointment?.date?.trim() || "";
    const time = body.appointment?.time?.trim() || "";
    const consultationType =
      body.appointment?.consultationType === "online" ? "online" : "presencial";
    const urgency = body.appointment?.urgency?.trim() || "medium";
    const area = body.area?.trim() || null;
    const caseDescription = body.caseDescription?.trim() || null;
    const notes = body.notes?.trim() || null;

    if (name.length < 2) errors.push("Nome do cliente é obrigatório.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errors.push("E-mail do cliente inválido.");
    if (phone.length < 10) errors.push("Telefone do cliente inválido.");
    if (!lawyerId) errors.push("Selecione um advogado.");
    // BUG-017: antes só validava "é uma data parseável" — passado, fim de
    // semana e mais de 90 dias à frente passavam batido no POST, mesmo já
    // sendo rejeitados pelo GET de disponibilidade. Mesma regra dos dois
    // lados agora (isDateAvailable), para o cliente da API não conseguir
    // contornar simplesmente pulando o GET.
    if (!date) errors.push("Data preferencial é obrigatória.");
    else if (!isDateAvailable(date))
      errors.push(
        "Data preferencial indisponível (passado, mais de 90 dias à frente, ou fim de semana).",
      );
    if (!ALL_TIME_SLOTS.includes(time))
      errors.push("Horário preferencial inválido.");
    if (!body.lgpdConsent)
      errors.push("É necessário concordar com o tratamento dos dados (LGPD).");

    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, message: errors.join(" "), errors },
        { status: 400 },
      );
    }

    // ---- Resolve o advogado no SERVIDOR (BUG-004/BUG-024) ----
    // Nunca confiar em nome/e-mail vindos do payload: um cliente da API
    // poderia informar seu próprio e-mail como "advogado" e receber, de
    // volta, CPF/telefone/descrição do caso de outra pessoa.
    // Fase 1.2E (MT-4) — também precisa ser MEMBRO do tenant deste site:
    // sem isso, o visitante de um tenant poderia agendar com um advogado de
    // outro escritório (IDOR entre tenants).
    const lawyer = await prisma.user.findFirst({
      where: {
        id: lawyerId!,
        active: true,
        bookable: true,
        ...HUMAN_ONLY,
        tenantMemberships: {
          some: { tenantId: tenant.tenantId, active: true },
        },
      },
      select: { id: true, name: true, email: true },
    });
    if (!lawyer) {
      return NextResponse.json(
        {
          success: false,
          message: "Advogado selecionado inválido ou indisponível.",
          errors: ["Advogado selecionado inválido ou indisponível."],
        },
        { status: 400 },
      );
    }

    // ---- Revalida disponibilidade no momento do POST (BUG-012/BUG-017) ----
    // Nunca confiar só no horário que a tela mostrou minutos atrás — reduz
    // (não elimina: não há constraint única no banco para isso, mudança de
    // schema fora do escopo desta correção) a janela de double booking entre
    // duas solicitações quase simultâneas para o mesmo advogado/horário.
    const bookedSlots = await getBookedSlots(date, tenant.tenantId, lawyer.id);
    if (bookedSlots.includes(time)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Este horário acabou de ser reservado por outra pessoa. Escolha outro horário.",
          errors: ["Horário indisponível."],
        },
        { status: 409 },
      );
    }

    // ---- 1) Persiste o agendamento (antes do e-mail: nunca perder dado) ----
    const booking = await prisma.booking.create({
      data: {
        tenantId: tenant.tenantId,
        clientName: name,
        clientEmail: email,
        clientPhone: phone,
        clientCpf: cpf,
        lawyerId: lawyer.id,
        lawyerName: lawyer.name,
        lawyerEmail: lawyer.email,
        area,
        caseDescription,
        notes,
        urgency,
        preferredDate: date,
        preferredTime: time,
        consultationType,
        status: "NOVO",
        source: "website",
        lgpdConsent: true,
      },
    });

    // ---- CRM: liga o agendamento ao lead (conversão = semente de ML) ----
    // Best-effort: nunca invalida o agendamento. Liga por trackingCode e, em
    // fallback, pelo e-mail do cliente.
    try {
      await linkLeadConversion({
        trackingCode: body.trackingCode,
        email,
        bookingId: booking.id,
        tenantId: tenant.tenantId,
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
      });
    } catch (linkError) {
      console.error("Agendamento salvo, mas falha ao ligar lead:", linkError);
    }

    // ---- 2) E-mails (best-effort: falha de e-mail não invalida o registro) ----
    let emailSent = false;
    try {
      const host = process.env.SMTP_HOST?.trim();
      const user = process.env.SMTP_USER?.trim();
      const password =
        process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();

      if (host && user && password) {
        const transporter = createTransporter();
        const dataHora = new Date().toLocaleString("pt-BR");

        // Destinatários internos: advogado escolhido (resolvido no servidor)
        // + cópia fixa (deduplicado, sem entradas vazias).
        const recipients = Array.from(
          new Set(
            [lawyer.email, FIXED_COPY_EMAIL].filter((e): e is string =>
              Boolean(e),
            ),
          ),
        );

        const safe = {
          name: escapeHtml(name),
          email: escapeHtml(email),
          phone: escapeHtml(body.client?.phone || phone),
          cpf: escapeHtml(cpf || "Não informado"),
          lawyer: escapeHtml(lawyer.name),
          area: escapeHtml(area || "Não informada"),
          date: escapeHtml(date),
          time: escapeHtml(time),
          local: consultationType === "online" ? "Online" : "Presencial",
          urgency: escapeHtml(URGENCY_LABEL[urgency] || urgency),
          description: escapeHtml(caseDescription || "—").replace(
            /\n/g,
            "<br>",
          ),
          notes: escapeHtml(notes || "—").replace(/\n/g, "<br>"),
        };

        const adminHtml = `
        <!DOCTYPE html><html><head><meta charset="utf-8"><style>
          body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
          .container{max-width:600px;margin:0 auto;padding:20px}
          .header{background:#14345A;color:#fff;padding:20px;text-align:center}
          .content{background:#f9f9f9;padding:20px;margin-top:20px}
          .value{margin-top:5px;padding:10px;background:#fff;border-left:3px solid #14345A}
          .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
        </style></head><body><div class="container">
          <div class="header"><h1>📅 Novo Agendamento</h1></div>
          <div class="content">
            <p>Uma nova solicitação de agendamento foi recebida pelo site.</p>
            <div class="value">
              <div><strong>Advogado solicitado:</strong> ${safe.lawyer}</div>
              <div><strong>Área:</strong> ${safe.area}</div>
              <div><strong>Data/horário desejado:</strong> ${safe.date} às ${safe.time}</div>
              <div><strong>Tipo:</strong> ${safe.local}</div>
              <div><strong>Urgência:</strong> ${safe.urgency}</div>
            </div>
            <p style="margin-top:16px"><strong>📌 Cliente</strong></p>
            <div class="value">
              <div><strong>Nome:</strong> ${safe.name}</div>
              <div><strong>E-mail:</strong> ${safe.email}</div>
              <div><strong>Telefone/WhatsApp:</strong> ${safe.phone}</div>
              <div><strong>CPF:</strong> ${safe.cpf}</div>
            </div>
            <p style="margin-top:16px"><strong>📝 Descrição do caso</strong></p>
            <div class="value">${safe.description}</div>
            <p style="margin-top:16px"><strong>🗒️ Observações</strong></p>
            <div class="value">${safe.notes}</div>
            <p style="margin-top:16px"><strong>📅 Recebido em:</strong> ${escapeHtml(dataHora)}</p>
            <p style="margin-top:16px;font-size:13px;color:#666">
              Acesse o painel para confirmar ou gerenciar este agendamento.
            </p>
          </div>
          <div class="footer"><p>Sistema de Agendamento · LegisPro</p></div>
        </div></body></html>`;

        await transporter.sendMail({
          from: mailFrom(),
          to: recipients,
          replyTo: `"${name}" <${email}>`,
          subject: `Novo agendamento: ${name} — ${date} ${time}`,
          html: adminHtml,
          text:
            `Novo agendamento pelo site.\n\n` +
            `Advogado: ${lawyer.name}\nÁrea: ${area || "Não informada"}\n` +
            `Data/horário: ${date} às ${time}\nTipo: ${safe.local}\nUrgência: ${URGENCY_LABEL[urgency] || urgency}\n\n` +
            `Cliente: ${name}\nE-mail: ${email}\nTelefone: ${body.client?.phone || phone}\nCPF: ${cpf || "Não informado"}\n\n` +
            `Descrição: ${caseDescription || "—"}\nObservações: ${notes || "—"}\n\n` +
            `Recebido em: ${dataHora}`,
        });

        // Auto-resposta ao cliente. Assinatura: nome/OAB do advogado quando
        // configurados (LAWYER_CONFIG, ver src/config/lawyer.ts — sem
        // fallback para a identidade da Karine), senão só "LegisPro".
        const signatureName = LAWYER_CONFIG.name || "LegisPro";
        const signatureOab = LAWYER_CONFIG.oabNumber
          ? `<br>OAB/RS ${escapeHtml(LAWYER_CONFIG.oabNumber)}`
          : "";
        const signatureOabText = LAWYER_CONFIG.oabNumber
          ? `\nOAB/RS ${LAWYER_CONFIG.oabNumber}`
          : "";
        await transporter.sendMail({
          from: mailFrom(),
          to: email,
          subject: "Recebemos sua solicitação de agendamento",
          html: `
          <!DOCTYPE html><html><head><meta charset="utf-8"><style>
            body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
            .container{max-width:600px;margin:0 auto;padding:20px}
            .header{background:#14345A;color:#fff;padding:20px;text-align:center}
            .content{background:#f9f9f9;padding:20px;margin-top:20px}
            .box{margin-top:16px;padding:14px;background:#fff;border-left:3px solid #14345A}
            .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
          </style></head><body><div class="container">
            <div class="header"><h1>Solicitação recebida</h1></div>
            <div class="content">
              <p>Olá, <strong>${safe.name}</strong>.</p>
              <p>Recebemos sua solicitação de agendamento e em breve entraremos em contato para <strong>confirmar a data e o horário</strong>.</p>
              <div class="box">
                <div><strong>Data desejada:</strong> ${safe.date} às ${safe.time}</div>
                <div><strong>Tipo:</strong> ${safe.local}</div>
              </div>
              <p style="margin-top:16px">Atendimento: segunda a sexta, das 9h às 18h. Solicitações fora desse horário são respondidas no próximo dia útil.</p>
              <p>Este canal é informativo e inicial, não constituindo orientação jurídica formal (Código de Ética da OAB).</p>
              <p>Atenciosamente,<br><strong>${escapeHtml(signatureName)}</strong>${signatureOab}</p>
            </div>
            <div class="footer"><p>Este é um e-mail automático. Por favor, não responda diretamente.</p></div>
          </div></body></html>`,
          text:
            `Olá, ${name}.\n\nRecebemos sua solicitação de agendamento para ${date} às ${time} (${safe.local}). ` +
            `Em breve entraremos em contato para confirmar.\n\nAtenciosamente,\n${signatureName}${signatureOabText}`,
        });

        emailSent = true;
      } else {
        console.warn(
          "⚠️ Agendamento salvo, mas SMTP não configurado — e-mail não enviado.",
        );
      }
    } catch (mailError) {
      console.error(
        "❌ Agendamento salvo, mas falha ao enviar e-mail:",
        mailError,
      );
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "Solicitação de agendamento enviada com sucesso! Em breve confirmaremos data e horário.",
        data: { id: booking.id, status: booking.status, emailSent },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PublicTenantResolutionError) {
      return NextResponse.json(
        {
          success: false,
          message: "Site não encontrado.",
          error: "UNKNOWN_SITE",
        },
        { status: error.status },
      );
    }
    // BUG-018: nunca devolver error.message a um cliente anônimo — só loga
    // no servidor. Mensagem genérica, sem detalhe de SMTP/config/banco.
    console.error("Erro na API de agendamento:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Erro interno ao processar o agendamento.",
        error: "INTERNAL_ERROR",
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "API de agendamento funcionando",
    version: "2.0.0",
  });
}
