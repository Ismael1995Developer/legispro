import { notFound } from "next/navigation";
import ProcessoForm from "@/components/painel/ProcessoForm";

export const dynamic = "force-dynamic";

export default async function EditarProcessoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <ProcessoForm processId={numId} />;
}
