import DocumentGenerator from "@/components/painel/DocumentGenerator";

export const dynamic = "force-dynamic";

export default async function GerarDocumentoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const { clienteId } = await searchParams;
  const parsed = clienteId ? Number(clienteId) : NaN;
  const initialClientId = Number.isFinite(parsed) ? parsed : undefined;

  return <DocumentGenerator initialClientId={initialClientId} />;
}
