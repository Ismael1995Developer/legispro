import AtualizacoesProcessuais from "@/components/painel/AtualizacoesProcessuais";
import CaixaPublicacoes from "@/components/painel/publicacoes/CaixaPublicacoes";
import ProcessosIdentificados from "@/components/painel/publicacoes/ProcessosIdentificados";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Atualizações processuais | LegisPro",
};

export default async function AtualizacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ processo?: string }>;
}) {
  const { processo } = await searchParams;
  const parsed = processo ? Number(processo) : NaN;
  // ?processo=ID — vindo do badge de sugestão no Kanban.
  const processId = Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  const user = await getCurrentUser();
  const isAdmin = user?.role === "ADMIN";
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          Atualizações processuais
        </h1>
        <p className="text-sm text-gray-500">
          Primeiro, as comunicações recebidas pelo monitoramento jurídico, para
          triagem; abaixo, as publicações e intimações consultadas pela OAB,
          incluídas em todos os planos.
        </p>
      </div>
      <CaixaPublicacoes isAdmin={isAdmin} initialProcessId={processId} />
      <ProcessosIdentificados />
      <AtualizacoesProcessuais compact={false} />
    </div>
  );
}
