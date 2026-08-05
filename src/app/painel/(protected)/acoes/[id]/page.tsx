import { notFound } from "next/navigation";
import AcaoDetail from "@/components/painel/AcaoDetail";

export const metadata = { title: "Detalhes da ação | Sistema Karine Paulino" };

export default async function AcaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <AcaoDetail actionId={id} />;
}
