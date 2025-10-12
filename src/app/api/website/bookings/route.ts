import { NextRequest, NextResponse } from "next/server";

// Configuração para export estático
export const dynamic = "force-static";
import { ProcessedBooking } from "@/types/website-booking";

// Simular dados de agendamentos (em produção, viria do banco de dados)
const mockBookings: ProcessedBooking[] = [
  {
    id: "booking-1",
    client_id: "client-1",
    appointment_id: "appointment-1",
    calendar_event_id: "event-1",
    crm_status: "novo",
    created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    processed_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    status: "processed",
  },
  {
    id: "booking-2",
    client_id: "client-2",
    appointment_id: "appointment-2",
    calendar_event_id: "event-2",
    crm_status: "novo",
    created_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    processed_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    status: "processed",
  },
  {
    id: "booking-3",
    client_id: "client-3",
    appointment_id: "appointment-3",
    calendar_event_id: "event-3",
    crm_status: "novo",
    created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    processed_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    status: "processed",
  },
  {
    id: "booking-4",
    client_id: "client-4",
    appointment_id: "appointment-4",
    calendar_event_id: "event-4",
    crm_status: "novo",
    created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    processed_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    status: "pending",
  },
];

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "10");
    const offset = parseInt(searchParams.get("offset") || "0");

    let filteredBookings = mockBookings;

    // Filtrar por status se especificado
    if (status && ["pending", "processed", "failed"].includes(status)) {
      filteredBookings = mockBookings.filter(
        (booking) => booking.status === status,
      );
    }

    // Aplicar paginação
    const paginatedBookings = filteredBookings.slice(offset, offset + limit);

    // Calcular estatísticas
    const total = filteredBookings.length;
    const processed = filteredBookings.filter(
      (b) => b.status === "processed",
    ).length;
    const pending = filteredBookings.filter(
      (b) => b.status === "pending",
    ).length;
    const failed = filteredBookings.filter((b) => b.status === "failed").length;

    return NextResponse.json({
      success: true,
      data: {
        bookings: paginatedBookings,
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + limit < total,
        },
        statistics: {
          total,
          processed,
          pending,
          failed,
          successRate: total > 0 ? (processed / total) * 100 : 0,
        },
      },
    });
  } catch (error) {
    console.error("Erro ao buscar agendamentos:", error);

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

// Endpoint para obter estatísticas dos agendamentos
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === "statistics") {
      const total = mockBookings.length;
      const processed = mockBookings.filter(
        (b) => b.status === "processed",
      ).length;
      const pending = mockBookings.filter((b) => b.status === "pending").length;
      const failed = mockBookings.filter((b) => b.status === "failed").length;

      // Agendamentos de hoje
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayBookings = mockBookings.filter(
        (b) => new Date(b.created_at) >= today,
      ).length;

      // Agendamentos desta semana
      const thisWeek = new Date();
      thisWeek.setDate(thisWeek.getDate() - thisWeek.getDay());
      thisWeek.setHours(0, 0, 0, 0);
      const weekBookings = mockBookings.filter(
        (b) => new Date(b.created_at) >= thisWeek,
      ).length;

      return NextResponse.json({
        success: true,
        data: {
          total,
          processed,
          pending,
          failed,
          today: todayBookings,
          thisWeek: weekBookings,
          successRate: total > 0 ? (processed / total) * 100 : 0,
        },
      });
    }

    return NextResponse.json(
      {
        success: false,
        message: "Ação não reconhecida",
        error: {
          code: "INVALID_ACTION",
          details: 'Ação deve ser "statistics"',
        },
      },
      { status: 400 },
    );
  } catch (error) {
    console.error("Erro ao processar requisição:", error);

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
