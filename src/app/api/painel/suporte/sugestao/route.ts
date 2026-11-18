import { NextRequest } from "next/server";
import { handleIdeaPost } from "@/lib/ia/suporte-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — envia uma sugestão à LeadForge (aparece em Ideias). Feature-044. */
export function POST(req: NextRequest) {
  return handleIdeaPost(req);
}
