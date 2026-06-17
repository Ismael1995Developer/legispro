import { notFound } from "next/navigation";
import ClienteForm from "@/components/painel/ClienteForm";

export const dynamic = "force-dynamic";

export default async function EditarClientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <ClienteForm clienteId={numId} />;
}
