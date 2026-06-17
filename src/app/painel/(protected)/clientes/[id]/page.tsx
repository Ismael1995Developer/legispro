import { notFound } from "next/navigation";
import ClienteDetail from "@/components/painel/ClienteDetail";

export const dynamic = "force-dynamic";

export default async function ClientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <ClienteDetail clienteId={numId} />;
}
