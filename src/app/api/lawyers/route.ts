import { calculateExperience } from "@/hooks/useExperienceCalculation";
import { NextRequest, NextResponse } from "next/server";

// Configuração para export estático
export const dynamic = "force-static";

// Dados mockados dos advogados (em produção, isso viria do banco de dados)
const mockLawyers = [
  {
    id: 1,
    name: "Dra. Karine Paulino",
    email: "karine@karinepaulino.com.br",
    phone: "(54) 99214-3922",
    whatsapp: "(54) 9214-3922",
    oab_number: "137.760",
    oab_state: "RS",
    profile_image: "/images/karine-paulino.webp",
    bio: `Advogada atuante em Direito do Trabalho, Família e Criminal com mais de ${calculateExperience("2022-09-01")}+ anos de experiência.`,
    experience_years: calculateExperience("2022-09-01"),
    is_active: true,
    specializations: [
      {
        id: 1,
        name: "Direito Trabalhista",
        slug: "trabalhista",
        description:
          "Direitos trabalhistas, rescisões e consultoria trabalhista",
        icon: "⚖️",
        color: "#1e40af",
        is_active: true,
      },
      {
        id: 2,
        name: "Direito de Família",
        slug: "familia",
        description: "Divórcio, pensão alimentícia e guarda de filhos",
        icon: "👨‍👩‍👧‍👦",
        color: "#dc2626",
        is_active: true,
      },
      {
        id: 3,
        name: "Direito Criminal",
        slug: "criminal",
        description: "Defesa criminal e consultoria jurídica",
        icon: "🛡️",
        color: "#059669",
        is_active: true,
      },
    ],
    availability: {
      id: 1,
      lawyer_id: 1,
      day_of_week: 1, // Segunda-feira
      start_time: "08:00",
      end_time: "18:00",
      is_available: true,
      max_appointments_per_day: 8,
      appointment_duration_minutes: 60,
    },
    rating: 4.9,
    success_rate: 95,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

// GET - Buscar todos os advogados
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const specialization = searchParams.get("specialization");
    const is_active = searchParams.get("is_active");

    let filteredLawyers = mockLawyers;

    // Filtrar por especialização
    if (specialization) {
      filteredLawyers = filteredLawyers.filter((lawyer) =>
        lawyer.specializations.some(
          (spec) =>
            spec.slug === specialization ||
            spec.id === parseInt(specialization),
        ),
      );
    }

    // Filtrar por status ativo
    if (is_active !== null) {
      filteredLawyers = filteredLawyers.filter(
        (lawyer) => lawyer.is_active === (is_active === "true"),
      );
    }

    return NextResponse.json({
      success: true,
      message: "Advogados retornados com sucesso",
      data: {
        lawyers: filteredLawyers,
        pagination: {
          total: filteredLawyers.length,
          limit: 100,
          offset: 0,
          hasMore: false,
        },
      },
    });
  } catch (error) {
    console.error("Erro ao buscar advogados:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Erro interno do servidor",
      },
      { status: 500 },
    );
  }
}

// POST - Criar nova solicitação de agendamento
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validação básica
    if (
      !data.lawyer_id ||
      !data.specialization_id ||
      !data.client_name ||
      !data.client_email
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Dados obrigatórios não fornecidos",
        },
        { status: 400 },
      );
    }

    // Simular criação de agendamento
    const booking = {
      id: Date.now(),
      ...data,
      status: "pending",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Em produção, aqui você salvaria no banco de dados
    console.log("Nova solicitação de agendamento:", booking);

    return NextResponse.json(
      {
        success: true,
        message: "Solicitação de agendamento criada com sucesso",
        data: booking,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro ao criar agendamento:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Erro interno do servidor",
      },
      { status: 500 },
    );
  }
}
