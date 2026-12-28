import Link from "next/link";
import { Lock } from "lucide-react";
import { UPGRADE_PATH } from "@/components/plano/LimitReachedNotice";
import { FONTE_PUBLICACOES_JUDICIAIS } from "@/lib/ui/termos-juridicos";

/**
 * Aviso de "monitoramento avançado fora do plano" (Feature-043). Diz primeiro
 * o que já está incluído (consulta pela OAB no diário oficial) e depois o que
 * o upgrade de plano acrescenta. Não há extra avulso. Só o ADMIN vê o botão,
 * porque só ele abre a tela de contratação.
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
      <div className="min-w-0 flex-1 basis-60 space-y-1">
        <p className="mb-0 text-xs">
          <strong className="font-semibold">Já incluído no seu plano:</strong>{" "}
          consulta gratuita das publicações e intimações da sua OAB no{" "}
          {FONTE_PUBLICACOES_JUDICIAIS}.
        </p>
        <p className="mb-0 text-xs">
          <strong className="font-semibold">Com upgrade de plano:</strong> o
          monitoramento jurídico avançado acompanha também processos com sigilo
          e casos mais complexos, com recebimento automático. O conteúdo
          sigiloso continua restrito à consulta no tribunal.
        </p>
        <p className="mb-0 text-xs">
          As comunicações já recebidas continuam disponíveis.
        </p>
      </div>
      {podeContratar ? (
        <Link
          href={UPGRADE_PATH}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Fazer upgrade de plano
        </Link>
      ) : null}
    </div>
  );
}
