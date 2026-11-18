import { painelPonteRoute } from "@/lib/ia/plano-route";
import { fetchReferralView } from "@/lib/ia/leadforge-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — programa de indicações do escritório (regras, link e números). Feature-044. */
export function GET() {
  return painelPonteRoute(fetchReferralView);
}
