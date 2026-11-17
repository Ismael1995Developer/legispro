import { painelPonteRoute } from "@/lib/ia/plano-route";
import { fetchPlanoView } from "@/lib/ia/leadforge-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — plano, próxima cobrança e últimas faturas (vêm da LeadForge). */
export function GET() {
  return painelPonteRoute(fetchPlanoView);
}
