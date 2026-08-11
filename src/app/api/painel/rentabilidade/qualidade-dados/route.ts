import { NextResponse } from "next/server";
import { requireProfitabilityAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getDataQuality } from "@/lib/rentabilidade/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireProfitabilityAccess();
    const quality = await getDataQuality();
    return NextResponse.json({ quality });
  } catch (error) {
    return handleApiError(error);
  }
}
