import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import IntegracoesPagina from "@/components/painel/IntegracoesPagina";

export const dynamic = "force-dynamic";

export default async function IntegracoesRoute() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <IntegracoesPagina />;
}
