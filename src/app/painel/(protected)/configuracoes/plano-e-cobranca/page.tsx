import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import PlanoCobrancaPagina from "@/components/painel/PlanoCobrancaPagina";

export const dynamic = "force-dynamic";

export default async function PlanoCobrancaRoute() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <PlanoCobrancaPagina />;
}
