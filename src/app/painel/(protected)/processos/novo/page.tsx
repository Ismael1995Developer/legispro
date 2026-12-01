import ProcessoForm from "@/components/painel/ProcessoForm";
import { onlyDigits } from "@/lib/processos/cnj";

export const dynamic = "force-dynamic";

export default async function NovoProcessoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string; cnj?: string }>;
}) {
  const { clienteId, cnj } = await searchParams;
  const parsed = clienteId ? Number(clienteId) : NaN;
  const initialClientId = Number.isFinite(parsed) ? parsed : undefined;
  // Etapa 3A: "Cadastrar processo" na caixa de publicações abre já com o
  // CNJ; o formulário valida e busca as informações do escritório.
  const digits = onlyDigits(cnj).slice(0, 20);
  const initialCnj = digits.length === 20 ? digits : undefined;

  return (
    <ProcessoForm initialClientId={initialClientId} initialCnj={initialCnj} />
  );
}
