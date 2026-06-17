import ProcessoForm from "@/components/painel/ProcessoForm";

export const dynamic = "force-dynamic";

export default async function NovoProcessoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const { clienteId } = await searchParams;
  const parsed = clienteId ? Number(clienteId) : NaN;
  const initialClientId = Number.isFinite(parsed) ? parsed : undefined;

  return <ProcessoForm initialClientId={initialClientId} />;
}
