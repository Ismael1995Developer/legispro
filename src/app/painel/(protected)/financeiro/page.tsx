import { Suspense } from "react";
import FinanceiroList from "@/components/painel/FinanceiroList";
import { getFinanceUiPermissions } from "@/lib/financeiro/recurrence/ui-permissions";

export const dynamic = "force-dynamic";

export default async function FinanceiroPage() {
  const permissions = await getFinanceUiPermissions();
  // A tela lê aba, período e filtros da URL (useSearchParams).
  return (
    <Suspense fallback={<p className="text-sm text-gray-600">Carregando…</p>}>
      <FinanceiroList permissions={permissions} />
    </Suspense>
  );
}
