import { notFound } from "next/navigation";
import ProcessoDetail from "@/components/painel/ProcessoDetail";

export const dynamic = "force-dynamic";

export default async function ProcessoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <ProcessoDetail processId={numId} />;
}
