import ContratoForm from "@/components/painel/ContratoForm";

export const metadata = { title: "Novo contrato | Sistema Karine Paulino" };

export default async function NovoContratoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const value = Number((await searchParams).clienteId);
  return (
    <ContratoForm
      initialClientId={Number.isInteger(value) && value > 0 ? value : undefined}
    />
  );
}
