import { NextRequest } from "next/server";
import { handleSupportPost } from "@/lib/ia/suporte-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — abre um chamado na LeadForge (vira ticket). Feature-044. */
export function POST(req: NextRequest) {
  return handleSupportPost(req);
}
