import { NextRequest, NextResponse } from "next/server";
import {
  WebsiteBookingRequest,
  WebsiteBookingResponse,
  BookingValidationError,
} from "@/types/website-booking";

// Configuração para export estático
export const dynamic = "force-static";

// Função para validar os dados de entrada
function validateBookingData(data: unknown): {
  isValid: boolean;
  errors: BookingValidationError[];
} {
  const errors: BookingValidationError[] = [];

  // Type guard para verificar se data é um objeto
  if (!data || typeof data !== "object") {
    errors.push({
      field: "data",
      message: "Dados inválidos",
      code: "INVALID_DATA",
    });
    return { isValid: false, errors };
  }

  // Type assertion após validação
  const bookingData = data as Record<string, unknown>;

  // Validar estrutura básica
  if (!bookingData.client || typeof bookingData.client !== "object") {
    errors.push({
      field: "client",
      message: "Informações do cliente são obrigatórias",
      code: "MISSING_CLIENT_DATA",
    });
  }

  if (!bookingData.appointment || typeof bookingData.appointment !== "object") {
    errors.push({
      field: "appointment",
      message: "Informações do agendamento são obrigatórias",
      code: "MISSING_APPOINTMENT_DATA",
    });
  }

  // Validar dados do cliente
  if (bookingData.client) {
    const client = bookingData.client as Record<string, unknown>;
    if (
      !client.name ||
      typeof client.name !== "string" ||
      client.name.trim().length < 2
    ) {
      errors.push({
        field: "client.name",
        message:
          "Nome do cliente é obrigatório e deve ter pelo menos 2 caracteres",
        code: "INVALID_CLIENT_NAME",
      });
    }

    if (
      !client.email ||
      typeof client.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(client.email)
    ) {
      errors.push({
        field: "client.email",
        message: "Email válido é obrigatório",
        code: "INVALID_CLIENT_EMAIL",
      });
    }

    if (
      !client.phone ||
      typeof client.phone !== "string" ||
      client.phone.trim().length < 10
    ) {
      errors.push({
        field: "client.phone",
        message: "Telefone válido é obrigatório",
        code: "INVALID_CLIENT_PHONE",
      });
    }
  }

  // Validar dados do agendamento
  if (bookingData.appointment) {
    const appointment = bookingData.appointment as Record<string, unknown>;
    if (!appointment.date || typeof appointment.date !== "string") {
      errors.push({
        field: "appointment.date",
        message: "Data do agendamento é obrigatória",
        code: "MISSING_APPOINTMENT_DATE",
      });
    } else {
      const appointmentDate = new Date(appointment.date as string);
      const now = new Date();

      if (isNaN(appointmentDate.getTime())) {
        errors.push({
          field: "appointment.date",
          message: "Data do agendamento inválida",
          code: "INVALID_APPOINTMENT_DATE",
        });
      } else if (appointmentDate < now) {
        errors.push({
          field: "appointment.date",
          message: "Data do agendamento não pode ser no passado",
          code: "PAST_APPOINTMENT_DATE",
        });
      }
    }

    if (
      !appointment.time ||
      typeof appointment.time !== "string" ||
      !/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(appointment.time)
    ) {
      errors.push({
        field: "appointment.time",
        message: "Horário do agendamento é obrigatório (formato HH:MM)",
        code: "INVALID_APPOINTMENT_TIME",
      });
    }

    if (
      !appointment.type ||
      ![
        "initial_consultation",
        "follow_up",
        "case_analysis",
        "document_review",
      ].includes(appointment.type as string)
    ) {
      errors.push({
        field: "appointment.type",
        message: "Tipo de agendamento inválido",
        code: "INVALID_APPOINTMENT_TYPE",
      });
    }

    if (
      !appointment.location ||
      !["office", "online", "client_location"].includes(
        appointment.location as string,
      )
    ) {
      errors.push({
        field: "appointment.location",
        message: "Local do agendamento inválido",
        code: "INVALID_APPOINTMENT_LOCATION",
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// Função para processar o agendamento
async function processBooking(
  bookingData: WebsiteBookingRequest,
): Promise<WebsiteBookingResponse> {
  try {
    // 1. Criar cliente no CRM
    const clientData = {
      name: bookingData.client.name,
      email: bookingData.client.email,
      phone: bookingData.client.phone,
      document: bookingData.client.document || "",
      document_type: bookingData.client.document_type || "cpf",
      crm_status: "novo" as const,
      source: "website",
      created_at: new Date().toISOString(),
    };

    // Simular criação do cliente (substituir por chamada real da API)
    const clientId = `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    console.log("Cliente criado:", { clientId, clientData });

    // 2. Criar evento no calendário
    const appointmentDate = new Date(
      `${bookingData.appointment.date}T${bookingData.appointment.time}`,
    );
    const endDate = new Date(
      appointmentDate.getTime() + bookingData.appointment.duration * 60000,
    );

    const calendarEvent = {
      id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: `${bookingData.appointment.type.replace("_", " ")} - ${bookingData.client.name}`,
      description: `Agendamento via website\n\nCliente: ${bookingData.client.name}\nEmail: ${bookingData.client.email}\nTelefone: ${bookingData.client.phone}\n\n${bookingData.case_info ? `Tipo de caso: ${bookingData.case_info.case_type}\nDescrição: ${bookingData.case_info.description}\nUrgência: ${bookingData.case_info.urgency}` : ""}\n\n${bookingData.appointment.notes || ""}`,
      start: appointmentDate,
      end: endDate,
      type: "atendimento" as const,
      priority: bookingData.case_info?.urgency || ("media" as const),
      client_id: clientId,
      location:
        bookingData.appointment.location === "office"
          ? "Escritório"
          : bookingData.appointment.location === "online"
            ? "Online"
            : "Local do cliente",
      is_all_day: false,
      reminder_minutes: 30, // 30 minutos antes
      status: "agendado" as const,
      created_from_website: true,
      metadata: {
        source: "website",
        appointment_type: bookingData.appointment.type,
        case_type: bookingData.case_info?.case_type,
        urgency: bookingData.case_info?.urgency,
        ip_address: bookingData.metadata.ip_address,
        user_agent: bookingData.metadata.user_agent,
      },
    };

    console.log("Evento criado:", calendarEvent);

    // 3. Criar registro de processamento
    const processedBooking = {
      id: `booking-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      client_id: clientId,
      appointment_id: calendarEvent.id,
      calendar_event_id: calendarEvent.id,
      crm_status: "novo",
      created_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
      status: "processed" as const,
    };

    console.log("Agendamento processado:", processedBooking);

    return {
      success: true,
      message:
        "Agendamento criado com sucesso! Você receberá um email de confirmação.",
      data: {
        client_id: clientId,
        appointment_id: calendarEvent.id,
        calendar_event_id: calendarEvent.id,
        crm_status: "novo",
      },
    };
  } catch (error) {
    console.error("Erro ao processar agendamento:", error);

    return {
      success: false,
      message: "Erro interno do servidor ao processar o agendamento",
      error: {
        code: "PROCESSING_ERROR",
        details: error instanceof Error ? error.message : "Erro desconhecido",
      },
    };
  }
}

export async function POST(request: NextRequest) {
  try {
    // Verificar se é uma requisição válida
    if (request.method !== "POST") {
      return NextResponse.json(
        {
          success: false,
          message: "Método não permitido",
          error: {
            code: "METHOD_NOT_ALLOWED",
            details: "Apenas requisições POST são aceitas",
          },
        },
        { status: 405 },
      );
    }

    // Verificar Content-Type (pode ser null em alguns casos, mas tentar parsear mesmo assim)
    const contentType = request.headers.get("content-type");
    console.log("📥 Headers recebidos:", {
      contentType,
      allHeaders: Object.fromEntries(request.headers.entries()),
    });

    // Se não tiver Content-Type, tentar parsear mesmo assim (alguns clientes não enviam)
    if (contentType && !contentType.includes("application/json")) {
      console.error("❌ Content-Type inválido:", contentType);
      return NextResponse.json(
        {
          success: false,
          message: "Content-Type inválido",
          error: {
            code: "INVALID_CONTENT_TYPE",
            details: "Content-Type deve ser application/json",
          },
        },
        { status: 400 },
      );
    }

    // Parse do JSON
    let bookingData: WebsiteBookingRequest;
    try {
      const requestText = await request.text();
      console.log("📥 Dados recebidos:", requestText.substring(0, 500));
      bookingData = JSON.parse(requestText);
      console.log("📥 Dados parseados:", JSON.stringify(bookingData, null, 2));
    } catch (parseError) {
      console.error("❌ Erro ao fazer parse do JSON:", parseError);
      return NextResponse.json(
        {
          success: false,
          message: "JSON inválido",
          error: {
            code: "INVALID_JSON",
            details:
              parseError instanceof Error
                ? parseError.message
                : "Formato JSON inválido",
          },
        },
        { status: 400 },
      );
    }

    // Validar dados
    const validation = validateBookingData(bookingData);
    if (!validation.isValid) {
      console.error("❌ Erros de validação:", validation.errors);
      return NextResponse.json(
        {
          success: false,
          message: "Dados de agendamento inválidos",
          error: {
            code: "VALIDATION_ERROR",
            details: validation.errors,
            message: validation.errors
              .map((err) => `${err.field}: ${err.message}`)
              .join("; "),
          },
        },
        { status: 400 },
      );
    }

    // Processar agendamento
    const result = await processBooking(bookingData);

    if (result.success) {
      return NextResponse.json(result, { status: 201 });
    } else {
      return NextResponse.json(result, { status: 500 });
    }
  } catch (error) {
    console.error("Erro na API de agendamento:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro interno do servidor",
        error: {
          code: "INTERNAL_SERVER_ERROR",
          details: error instanceof Error ? error.message : "Erro desconhecido",
        },
      },
      { status: 500 },
    );
  }
}

// Endpoint para verificar status da API
export async function GET() {
  return NextResponse.json({
    success: true,
    message: "API de agendamento funcionando",
    version: "1.0.0",
    endpoints: {
      POST: "/api/website/booking - Criar novo agendamento",
      GET: "/api/website/booking - Status da API",
    },
  });
}
