import Link from "next/link";
import { Lock } from "lucide-react";
import { UPGRADE_PATH } from "@/components/plano/LimitReachedNotice";
import { RESTRICTED_CONTENT_MESSAGE } from "@/lib/publicacoes/text";

/**
 * Aviso de comunicação sob sigilo. Sem o monitoramento avançado no plano
 * (`convidar`), acrescenta um convite discreto; o link é só do ADMIN. O
 * convite não promete o conteúdo: ele segue restrito ao tribunal.
 */
export default function AvisoConteudoRestrito({
  convidar,
  podeContratar,
}: {
  convidar: boolean;
  podeContratar: boolean;
}) {
  return (
    <div className="mt-1">
      <p className="mb-0 flex items-start gap-1.5 text-xs text-gray-700">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {RESTRICTED_CONTENT_MESSAGE}
      </p>
      {convidar ? (
        <p className="mb-0 mt-1 pl-5 text-xs text-gray-600">
          O acompanhamento de processos sigilosos e de casos mais complexos está
          nos planos com monitoramento jurídico avançado.{" "}
          {podeContratar ? (
            <Link
              href={UPGRADE_PATH}
              className="inline-flex min-h-11 items-center font-medium text-primary-dark underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Ver planos
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
