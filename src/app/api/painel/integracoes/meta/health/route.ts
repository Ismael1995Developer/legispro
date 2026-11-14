import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { metaAdsProvider } from "@/lib/marketing/meta-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — status da integração Meta (Épico 06). Nunca devolve token. */
export async function GET() {
  try {
    await requirePlatformAdmin();
    const result = await metaAdsProvider.healthCheck();
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
