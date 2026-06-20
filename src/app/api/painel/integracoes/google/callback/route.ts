import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { exchangeCode } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** GET — callback do OAuth Google: troca o code por refresh token. */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const code = new URL(req.url).searchParams.get("code");
    if (!code) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes?google=erro", base),
      );
    }
    const ok = await exchangeCode(code);
    return NextResponse.redirect(
      new URL(`/painel/configuracoes?google=${ok ? "ok" : "erro"}`, base),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
