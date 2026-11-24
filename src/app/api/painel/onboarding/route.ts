import { painelPonteRoute } from "@/lib/ia/plano-route";
import {
  fetchOnboardingView,
  postOnboardingSnooze,
} from "@/lib/ia/leadforge-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — primeiros passos do escritório (Feature-052.4); a LeadForge decide o que está feito. */
export function GET() {
  return painelPonteRoute(fetchOnboardingView);
}

/** POST — "continuar depois": esconde o cartão por alguns dias. */
export function POST() {
  return painelPonteRoute(postOnboardingSnooze);
}
