import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import IndicacoesPagina from "@/components/painel/IndicacoesPagina";

export const dynamic = "force-dynamic";

export default async function IndicacoesRoute() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <IndicacoesPagina />;
}
