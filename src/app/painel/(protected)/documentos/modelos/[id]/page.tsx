import { notFound } from "next/navigation";
import TemplateEditor from "@/components/painel/TemplateEditor";

export const dynamic = "force-dynamic";

export default async function EditarModeloPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  return <TemplateEditor templateId={numId} />;
}
