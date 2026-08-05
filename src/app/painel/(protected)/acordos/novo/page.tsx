import AcordoForm from "@/components/painel/AcordoForm";

export const metadata = { title: "Novo acordo | Sistema Karine Paulino" };

export default async function NovoAcordoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const value = Number((await searchParams).clienteId);
  return (
    <AcordoForm
      initialClientId={Number.isInteger(value) && value > 0 ? value : undefined}
    />
  );
}
