import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import SuportePagina from "@/components/painel/SuportePagina";

export const dynamic = "force-dynamic";

export default async function SuporteRoute() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return <SuportePagina />;
}
