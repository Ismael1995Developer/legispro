import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";
import DocumentosIdentidadePagina from "@/components/painel/documentos/DocumentosIdentidadePagina";

export const dynamic = "force-dynamic";

export default async function IdentidadeDocumentosPage() {
  const user = await getCurrentUser();
  // Mesma restrição da grade de Configurações. A API ainda confere
  // `settings:EDIT`, o tenant da sessão e o modo somente leitura.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel/dashboard");
  }
  return (
    <div className="space-y-4">
      <header>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">
          Documentos e identidade visual
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Logotipo, timbrado, rodapé, marca-d&apos;água e margens dos documentos
          gerados pelo escritório.
        </p>
      </header>
      <DocumentosIdentidadePagina />
    </div>
  );
}
