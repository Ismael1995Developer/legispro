import { notFound } from "next/navigation";
import ClienteDetail from "@/components/painel/ClienteDetail";

export const dynamic = "force-dynamic";

export default async function ClientePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; entryId?: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  const query = await searchParams;
  const entryId = Number(query.entryId);
  return (
    <ClienteDetail
      clienteId={numId}
      initialTab={query.tab}
      highlightedEntryId={
        Number.isInteger(entryId) && entryId > 0 ? entryId : undefined
      }
    />
  );
}
