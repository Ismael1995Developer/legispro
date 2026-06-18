import { notFound } from "next/navigation";
import FinanceiroDetail from "@/components/painel/FinanceiroDetail";

export const dynamic = "force-dynamic";

export default async function LancamentoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <FinanceiroDetail entryId={numId} />;
}
