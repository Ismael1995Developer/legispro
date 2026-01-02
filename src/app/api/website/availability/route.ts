import { NextRequest, NextResponse } from "next/server";

// Configuração para export dinâmico
export const dynamic = "force-dynamic";

// Horários disponíveis padrão
const ALL_TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
  "18:00",
];

// Simulação de horários já agendados (em produção, isso viria de um banco de dados)
const getBookedSlots = (_date: string, _lawyerId?: number): string[] => {
  // Por enquanto, retornar array vazio (nenhum horário agendado)
  // Em produção, buscar do banco de dados usando _date e _lawyerId
  return [];
};

// Verificar se uma data está disponível
const isDateAvailable = (date: string): boolean => {
  const appointmentDate = new Date(date);
  const now = new Date();
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 90); // 90 dias no futuro

  // Verificar se a data é válida
  if (isNaN(appointmentDate.getTime())) {
    return false;
  }

  // Verificar se a data não é no passado
  if (appointmentDate < now) {
    return false;
  }

  // Verificar se a data não é muito no futuro (máximo 90 dias)
  if (appointmentDate > maxDate) {
    return false;
  }

  // Verificar se não é domingo (0) ou sábado (6)
  const dayOfWeek = appointmentDate.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return false;
  }

  return true;
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const lawyerId = searchParams.get("lawyer_id");

    // Validar parâmetros
    if (!date) {
      return NextResponse.json(
        {
          success: false,
          message: "Parâmetro 'date' é obrigatório",
          error: {
            code: "MISSING_DATE_PARAMETER",
            details: "O parâmetro 'date' é obrigatório (formato: YYYY-MM-DD)",
          },
        },
        { status: 400 },
      );
    }

    // Validar formato da data
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return NextResponse.json(
        {
          success: false,
          message: "Formato de data inválido",
          error: {
            code: "INVALID_DATE_FORMAT",
            details: "O formato da data deve ser YYYY-MM-DD",
          },
        },
        { status: 400 },
      );
    }

    // Verificar se a data está disponível
    if (!isDateAvailable(date)) {
      return NextResponse.json(
        {
          success: true,
          data: {
            available: false,
            reason:
              "Data não disponível (passado, muito no futuro, ou fim de semana)",
            availableSlots: [],
            bookedSlots: [],
          },
        },
        { status: 200 },
      );
    }

    // Obter horários agendados
    const bookedSlots = getBookedSlots(
      date,
      lawyerId ? parseInt(lawyerId, 10) : undefined,
    );

    // Calcular horários disponíveis
    const availableSlots = ALL_TIME_SLOTS.filter(
      (slot) => !bookedSlots.includes(slot),
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          available: true,
          date,
          lawyer_id: lawyerId ? parseInt(lawyerId, 10) : null,
          availableSlots,
          bookedSlots,
          totalSlots: ALL_TIME_SLOTS.length,
          availableCount: availableSlots.length,
          bookedCount: bookedSlots.length,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Erro na API de disponibilidade:", error);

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
export async function POST() {
  return NextResponse.json({
    success: true,
    message: "API de disponibilidade funcionando",
    version: "1.0.0",
    endpoints: {
      GET: "/api/website/availability?date=YYYY-MM-DD&lawyer_id=ID - Verificar disponibilidade",
    },
  });
}
