import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";
import AprendizadoSettings from "@/components/guia/AprendizadoSettings";

export const dynamic = "force-dynamic";

/**
 * Configurações → Aprendizado (Guia Inteligente). É PESSOAL: cada pessoa
 * ajusta o próprio aprendizado, então qualquer usuário logado do escritório
 * acessa (ao contrário do resto de Configurações, que é só do administrador).
 */
export default async function AprendizadoPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/painel/login");
  return (
    <div className="max-w-3xl space-y-6">
      <header>
        {user.role === "ADMIN" ? (
          <VoltarConfiguracoes />
        ) : (
          <Link
            href="/painel/dashboard"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Painel
          </Link>
        )}
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Aprendizado</h1>
      </header>
      <AprendizadoSettings />
    </div>
  );
}
