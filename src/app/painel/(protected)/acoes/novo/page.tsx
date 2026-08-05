import AcaoForm from "@/components/painel/AcaoForm";

export const metadata = { title: "Nova ação | Sistema Karine Paulino" };

export default async function NovaAcaoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const id = Number((await searchParams).clienteId);
  return (
    <AcaoForm
      initialClientId={Number.isInteger(id) && id > 0 ? id : undefined}
    />
  );
}
