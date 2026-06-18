import FinanceiroForm from "@/components/painel/FinanceiroForm";

export const dynamic = "force-dynamic";

export default async function NovoLancamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const { clienteId } = await searchParams;
  const parsed = clienteId ? Number(clienteId) : NaN;
  const initialClientId = Number.isFinite(parsed) ? parsed : undefined;

  return <FinanceiroForm initialClientId={initialClientId} />;
}
