import { NextRequest, NextResponse } from "next/server";

// Configuração para export estático
export const dynamic = "force-static";

// Dados mockados das especializações
const mockSpecializations = [
  {
    id: 1,
    name: "Direito Trabalhista",
    slug: "trabalhista",
    description: "Direitos trabalhistas, rescisões e consultoria trabalhista",
    icon: "⚖️",
    color: "#1e40af",
    is_active: true,
    lawyers_count: 2,
  },
  {
    id: 2,
    name: "Direito de Família",
    slug: "familia",
    description: "Divórcio, pensão alimentícia e guarda de filhos",
    icon: "👨‍👩‍👧‍👦",
    color: "#dc2626",
    is_active: true,
    lawyers_count: 1,
  },
  {
    id: 3,
    name: "Direito Criminal",
    slug: "criminal",
    description: "Defesa criminal e consultoria jurídica",
    icon: "🛡️",
    color: "#059669",
    is_active: true,
    lawyers_count: 1,
  },
  {
    id: 4,
    name: "Direito Civil",
    slug: "civil",
    description: "Contratos, responsabilidade civil e direitos do consumidor",
    icon: "📋",
    color: "#7c3aed",
    is_active: true,
    lawyers_count: 1,
  },
  {
    id: 5,
    name: "Direito Empresarial",
    slug: "empresarial",
    description: "Direito empresarial, contratos e consultoria empresarial",
    icon: "🏢",
    color: "#ea580c",
    is_active: true,
    lawyers_count: 1,
  },
  {
    id: 6,
    name: "Direito Previdenciário",
    slug: "previdenciario",
    description: "Aposentadoria, benefícios e consultoria previdenciária",
    icon: "👴",
    color: "#0891b2",
    is_active: true,
    lawyers_count: 1,
  },
];

// GET - Buscar todas as especializações
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const is_active = searchParams.get("is_active");

    let filteredSpecializations = mockSpecializations;

    // Filtrar por status ativo
    if (is_active !== null) {
      filteredSpecializations = filteredSpecializations.filter(
        (spec) => spec.is_active === (is_active === "true"),
      );
    }

    return NextResponse.json({
      success: true,
      message: "Especializações retornadas com sucesso",
      data: {
        specializations: filteredSpecializations,
        pagination: {
          total: filteredSpecializations.length,
          limit: 100,
          offset: 0,
          hasMore: false,
        },
      },
    });
  } catch (error) {
    console.error("Erro ao buscar especializações:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Erro interno do servidor",
      },
      { status: 500 },
    );
  }
}
