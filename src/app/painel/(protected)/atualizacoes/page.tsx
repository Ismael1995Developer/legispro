import AtualizacoesProcessuais from "@/components/painel/AtualizacoesProcessuais";

export const metadata = {
  title: "Atualizações processuais | Sistema Karine Paulino",
};

export default function AtualizacoesPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          Atualizações processuais
        </h1>
        <p className="text-sm text-gray-500">
          Publicações e movimentações encontradas por meio da integração
          processual.
        </p>
      </div>
      <AtualizacoesProcessuais compact={false} />
    </div>
  );
}
