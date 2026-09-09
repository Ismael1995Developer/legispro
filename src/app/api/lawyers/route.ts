import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { LAWYER_CONFIG } from "@/config/lawyer";
import {
  resolvePublicTenant,
  PublicTenantResolutionError,
} from "@/lib/tenant/public-resolution";

// Lê os advogados do banco do painel (não há mais ERP).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Áreas de atuação do escritório. Todo advogado cadastrado as oferece — usado
// na etapa "Escolha a Área de Atuação" do agendamento.
const FIRM_SPECIALIZATIONS = [
  {
    id: 1,
    name: "Direito Trabalhista",
    slug: "trabalhista",
    description: "Verbas rescisórias, acidentes, assédio e consultoria",
    icon: "⚖️",
    color: "#8B0000",
    is_active: true,
  },
  {
    id: 2,
    name: "Direito de Família",
    slug: "familia",
    description: "Divórcio, guarda, pensão alimentícia e visitas",
    icon: "👨‍👩‍👧‍👦",
    color: "#8B0000",
    is_active: true,
  },
  {
    id: 3,
    name: "Direito Criminal",
    slug: "criminal",
    description: "Defesa criminal, habeas corpus e medidas protetivas",
    icon: "🛡️",
    color: "#8B0000",
    is_active: true,
  },
];

// GET - Lista advogados disponíveis para o agendamento.
// Mostra apenas usuários ativos marcados como "agendáveis" (bookable):
// LAWYER é sempre agendável; ADMIN só quando habilitado; AUTHOR nunca.
export async function GET(request: NextRequest) {
  try {
    const tenant = await resolvePublicTenant(request);

    // E-mail do usuário NUNCA sai neste DTO público (BUG-024) — o booking
    // resolve o advogado pelo id no servidor (src/app/api/website/booking).
    // Fase 1.2E (MT-4) — só advogados MEMBROS deste tenant: o site de um
    // escritório nunca pode listar advogados de outro.
    const users = await prisma.user.findMany({
      where: {
        active: true,
        bookable: true,
        tenantMemberships: {
          some: { tenantId: tenant.tenantId, active: true },
        },
      },
      select: { id: true, name: true, bio: true, avatar: true },
      orderBy: { createdAt: "asc" },
    });

    const lawyers = users.map((u) => ({
      id: u.id,
      name: u.name,
      phone: LAWYER_CONFIG.phone,
      whatsapp: LAWYER_CONFIG.whatsapp,
      oab_number: LAWYER_CONFIG.oabNumber,
      oab_state: LAWYER_CONFIG.oabState,
      profile_image: u.avatar || undefined,
      bio: u.bio || undefined,
      is_active: true,
      specializations: FIRM_SPECIALIZATIONS,
    }));

    return NextResponse.json({
      success: true,
      message: "Advogados retornados com sucesso",
      data: {
        lawyers,
        pagination: {
          total: lawyers.length,
          limit: 100,
          offset: 0,
          hasMore: false,
        },
      },
    });
  } catch (error) {
    if (error instanceof PublicTenantResolutionError) {
      return NextResponse.json(
        { success: false, error: "Site não encontrado." },
        { status: error.status },
      );
    }
    console.error("Erro ao buscar advogados:", error);
    return NextResponse.json(
      { success: false, error: "Erro interno do servidor" },
      { status: 500 },
    );
  }
}
