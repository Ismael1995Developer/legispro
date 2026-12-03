/**
 * Identificação de um processo: o CLIENTE em destaque e o CNJ logo abaixo,
 * como informação secundária (com botão de copiar).
 *
 * Regras (docs/legispro/IDENTIFICACAO_PROCESSOS.md):
 * - `clientName` é o nome do cliente VINCULADO ao processo e já autorizado
 *   pela API que montou o dado. Este componente não busca nada.
 * - Sem cliente: "Cliente não vinculado". Nunca se deduz o cliente do nome
 *   das partes do texto.
 * - Sem CNJ: `pendingLabel` (padrão "Aguardando protocolo").
 */

import { ProcessNumberCopy } from "./ProcessNumberCopy";
import { cn } from "@/lib/utils";

export const UNLINKED_CLIENT_LABEL = "Cliente não vinculado";
export const RESTRICTED_CLIENT_LABEL = "Cliente com acesso restrito";

/** Texto do cliente para telas que montam a linha à mão (ver README). */
export function clientDisplayName(
  clientName: string | null | undefined,
  clientAccess?: "ok" | "restricted" | "unlinked",
): string {
  if (clientAccess === "restricted") return RESTRICTED_CLIENT_LABEL;
  return clientName?.trim() || UNLINKED_CLIENT_LABEL;
}

export interface ProcessIdentityProps {
  clientName: string | null | undefined;
  /**
   * `restricted`: o processo tem cliente, mas a pessoa não pode vê-lo. O
   * servidor NÃO envia o nome; aqui só se troca o rótulo. Sem esta prop (ou
   * `ok`/`unlinked`), nome vazio significa "Cliente não vinculado".
   */
  clientAccess?: "ok" | "restricted" | "unlinked";
  processNumber: string | null | undefined;
  /** Texto quando não há CNJ. `null` esconde a linha do número. */
  pendingLabel?: string | null;
  /** Se o nome do cliente é um link/botão, passe-o aqui já montado. */
  clientSlot?: React.ReactNode;
  className?: string;
  clientClassName?: string;
  numberClassName?: string;
}

export function ProcessIdentity({
  clientName,
  clientAccess,
  processNumber,
  pendingLabel = "Aguardando protocolo",
  clientSlot,
  className,
  clientClassName,
  numberClassName,
}: ProcessIdentityProps) {
  const restricted = clientAccess === "restricted";
  // Restrito nunca mostra nome, nem que o chamador o envie por engano.
  const name = restricted ? null : clientName?.trim() || null;
  const hasNumber = !!processNumber?.trim();
  return (
    <span className={cn("block min-w-0", className)}>
      <span
        className={cn(
          "block truncate font-medium",
          name ? "text-gray-900" : "text-gray-500 italic",
          clientClassName,
        )}
        title={name ?? undefined}
      >
        {restricted
          ? RESTRICTED_CLIENT_LABEL
          : (clientSlot ?? name ?? UNLINKED_CLIENT_LABEL)}
      </span>
      {hasNumber ? (
        <ProcessNumberCopy
          number={processNumber}
          className="max-w-full"
          numberClassName={cn("text-xs text-gray-500", numberClassName)}
        />
      ) : (
        pendingLabel && (
          <span className="block text-xs text-gray-500">{pendingLabel}</span>
        )
      )}
    </span>
  );
}
