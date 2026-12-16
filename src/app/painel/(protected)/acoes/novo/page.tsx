import AcaoForm from "@/components/painel/AcaoForm";
import { taskSuggestionTitle } from "@/lib/publicacoes/first-analysis";

export const metadata = { title: "Nova ação | LegisPro" };

export default async function NovaAcaoPage({
  searchParams,
}: {
  searchParams: Promise<{
    clienteId?: string;
    sugestao?: string;
    origem?: string;
  }>;
}) {
  const params = await searchParams;
  const id = Number(params.clienteId);
  // Feature-074.7: a URL traz só a chave da sugestão; o título vem da lista.
  const fromPublication = params.origem === "publicacao";
  return (
    <AcaoForm
      initialClientId={Number.isInteger(id) && id > 0 ? id : undefined}
      initialTitle={
        fromPublication
          ? (taskSuggestionTitle(params.sugestao) ?? undefined)
          : undefined
      }
      fromPublication={fromPublication}
    />
  );
}
