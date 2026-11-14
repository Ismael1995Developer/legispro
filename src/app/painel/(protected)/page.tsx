import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Feature-031.2: a antiga lista de artigos (blog do site da Karine) saiu do
 * SaaS; a entrada do painel é o dashboard. */
export default function PainelHomePage() {
  redirect("/painel/dashboard");
}
