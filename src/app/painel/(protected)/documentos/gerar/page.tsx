import DocumentGenerator from "@/components/painel/DocumentGenerator";

export const dynamic = "force-dynamic";

export default async function GerarDocumentoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string; templateId?: string }>;
}) {
  const { clienteId, templateId } = await searchParams;
  const toId = (v?: string) => {
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : undefined;
  };

  return (
    <DocumentGenerator
      initialClientId={toId(clienteId)}
      initialTemplateId={toId(templateId)}
    />
  );
}
