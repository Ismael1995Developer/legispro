import { notFound } from "next/navigation";
import FinanceiroForm from "@/components/painel/FinanceiroForm";

export const dynamic = "force-dynamic";

export default async function EditarLancamentoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <FinanceiroForm entryId={numId} />;
}
