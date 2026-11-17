import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";
import ImportExportHome from "@/components/painel/dados/ImportExportHome";

export const dynamic = "force-dynamic";

export default async function ImportacaoExportacaoPage() {
  const user = await getCurrentUser();
  // Mesma restrição da página de Configurações: só ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return (
    <div className="space-y-4">
      <header>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">
          Importação e exportação
        </h1>
      </header>
      <ImportExportHome />
    </div>
  );
}
