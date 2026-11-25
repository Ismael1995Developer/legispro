import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import MarketplacePagina from "@/components/painel/MarketplacePagina";

export const dynamic = "force-dynamic";

export default async function MarketplaceRoute() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <MarketplacePagina />;
}
