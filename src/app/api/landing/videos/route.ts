import { NextResponse } from "next/server";
import { fetchLandingVideos } from "@/lib/landing/videos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const videos = await fetchLandingVideos();
  return NextResponse.json(
    { videos },
    { headers: { "Cache-Control": "no-store" } },
  );
}
