import { painelPonteRoute } from "@/lib/ia/plano-route";
import { fetchExtrasView } from "@/lib/ia/leadforge-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — upgrade, recursos extras e serviços contratáveis (da LeadForge). */
export function GET() {
  return painelPonteRoute(fetchExtrasView);
}
