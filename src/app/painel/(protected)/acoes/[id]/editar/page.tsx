import { notFound } from "next/navigation";
import AcaoForm from "@/components/painel/AcaoForm";

export const metadata = { title: "Editar ação | LegisPro" };

export default async function EditarAcaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <AcaoForm actionId={id} />;
}
