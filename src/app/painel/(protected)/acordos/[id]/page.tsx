import { notFound } from "next/navigation";
import AcordoDetail from "@/components/painel/AcordoDetail";

export const metadata = {
  title: "Detalhes do acordo | Sistema Karine Paulino",
};

export default async function AcordoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <AcordoDetail agreementId={id} />;
}
