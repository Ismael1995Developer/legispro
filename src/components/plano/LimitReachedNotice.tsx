import Link from "next/link";
import { limitReachedMessage } from "@/lib/modules/limit-messages";
import type { LimitResource } from "@/lib/modules/limit-messages";

export const UPGRADE_PATH = "/painel/configuracoes/upgrade-extras";

/**
 * Aviso de limite atingido, com o caminho para ampliar o plano. Quem pode
 * contratar (administrador) vê o link; os demais veem a orientação de falar
 * com o administrador. Não é pop-up: fica no fluxo da página.
 */
export default function LimitReachedNotice({
  resource,
  message,
  canManagePlan = true,
  showAction = true,
}: {
  resource: LimitResource;
  /** Mensagem que o servidor devolveu, se houver; senão a padrão do recurso. */
  message?: string | null;
  canManagePlan?: boolean;
  /** `false` na própria tela de upgrade: o link levaria para a mesma página. */
  showAction?: boolean;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <p className="min-w-0 flex-1">
        {message?.trim() || limitReachedMessage(resource)}
      </p>
      {!showAction ? null : canManagePlan ? (
        <Link
          href={UPGRADE_PATH}
          className="shrink-0 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Ver upgrade e extras
        </Link>
      ) : (
        <p className="shrink-0 font-medium">
          Fale com o administrador do escritório.
        </p>
      )}
    </div>
  );
}
