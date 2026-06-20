import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { buildAuthUrl } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — inicia o OAuth do Google (redireciona ao consentimento). */
export async function GET() {
  try {
    await requireAdmin();
    const url = await buildAuthUrl();
    if (!url) {
      return NextResponse.redirect(
        new URL(
          "/painel/configuracoes?google=sem_credenciais",
          process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
        ),
      );
    }
    return NextResponse.redirect(url);
  } catch (error) {
    return handleApiError(error);
  }
}
