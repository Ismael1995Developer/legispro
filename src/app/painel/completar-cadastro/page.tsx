import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { readLeadforgeBase } from "@/lib/landing/offer";
import CompletarCadastroForm from "./CompletarCadastroForm";

// Rota IRMÃ de `(protected)`, como `/painel/trocar-senha`: dentro do grupo,
// o redirect do layout (Feature-049) faria loop nesta própria página.
export const dynamic = "force-dynamic";

export default async function CompletarCadastroPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/painel/login");
  if (!user.adultPending) redirect("/painel");
  const base = readLeadforgeBase();

  return (
    <div className="flex min-h-[100vh] items-center justify-center bg-gradient-to-br from-legis-navy to-legis-blue px-4 py-16 md:py-24">
      <div className="w-full max-w-md">
        {/* bg-neutral-white: ver o comentário na tela de login. */}
        <div className="rounded-2xl border-t-4 border-secondary bg-neutral-white p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold text-gray-900">
              Complete seu cadastro
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Para continuar usando o sistema, informe sua data de nascimento e
              confirme a declaração. O uso é permitido apenas para pessoas com
              18 anos ou mais.
            </p>
          </div>
          <CompletarCadastroForm
            termsUrl={base ? `${base}/politicas/termos` : null}
          />
        </div>
      </div>
    </div>
  );
}
