import Link from "next/link";
import { Lock } from "lucide-react";

/**
 * Aviso de "SIJ fora do plano" (Feature-043): o SIJ vem no Plus e no Premium;
 * no Basic é um extra. Só o ADMIN vê o botão, porque só ele abre a tela de
 * contratação (Configurações › Upgrade e serviços extras).
 */
export default function SijForaDoPlano({
  podeContratar,
  className = "",
}: {
  podeContratar: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-3 border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-900 ${className}`}
    >
      <Lock aria-hidden="true" className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">
        O monitoramento jurídico (recebimento automático de publicações e
        intimações) não está no seu plano. Ele vem nos planos Plus e Premium e
        pode ser contratado à parte no Basic. As comunicações já recebidas
        continuam disponíveis.
      </p>
      {podeContratar ? (
        <Link
          href="/painel/configuracoes/upgrade-extras"
          className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Contratar
        </Link>
      ) : null}
    </div>
  );
}
