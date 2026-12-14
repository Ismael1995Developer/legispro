/**
 * Apresentação de um lançamento na lista e no detalhe: rótulos por tipo e
 * ações oferecidas. Só decide o que a TELA mostra — a API continua sendo a
 * autoridade (permissão, saldo e transições).
 */

import {
  dateOnlyKey,
  diffDaysBetweenDateKeys,
  saoPauloDateKey,
} from "@/lib/datas";
import { ENTRY_STATUS_META, formatBRL } from "./labels";
import type { FinanceUiPermissions } from "./recurrence/presentation";
import type { EntryDTO } from "./types";

type Typed = Pick<EntryDTO, "type">;
type TypedStatus = Pick<EntryDTO, "type" | "status">;

/** Receita quitada é "Recebido"; despesa quitada é "Pago". */
export function entryStatusLabel(e: TypedStatus): string {
  return e.status === "pago" && e.type === "receita"
    ? "Recebido"
    : ENTRY_STATUS_META[e.status].label;
}

/** "+ R$ 50,00" / "− R$ 50,00" com espaços que não quebram a linha. */
export function formatSignedBRL(e: Typed, value: number): string {
  const sign = e.type === "receita" ? "+" : "−";
  return `${sign} ${formatBRL(value)}`.replace(/\s/g, " ");
}

/** Verbo da baixa pelo tipo. Cancelado e quitado não têm baixa a fazer. */
export function settleActionLabel(e: TypedStatus): string | null {
  if (e.status === "pago" || e.status === "cancelado") return null;
  const noun = e.type === "receita" ? "recebimento" : "pagamento";
  return e.status === "parcial" ? `Completar ${noun}` : `Registrar ${noun}`;
}

/** "há 3 dias" para vencidos; `null` para o resto. */
export function overdueLabel(
  e: Pick<EntryDTO, "status" | "dueDate">,
  today: string = saoPauloDateKey(),
): string | null {
  if (e.status !== "vencido") return null;
  const due = dateOnlyKey(e.dueDate);
  if (!due) return null;
  const days = diffDaysBetweenDateKeys(due, today);
  if (days <= 0) return null;
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

export interface EntryActionFlags {
  /** Botão principal: registrar/completar pagamento ou recebimento. */
  settle: boolean;
  /** Histórico de liquidações e estorno. */
  history: boolean;
  edit: boolean;
  delete: boolean;
}

/** Ações da linha. Excluir só aparece quando a API aceitaria: sem baixa, fora
 * de recorrência (o período seria recriado) e fora de acordo. */
export function entryActions(
  e: Pick<
    EntryDTO,
    "type" | "status" | "recurrenceId" | "agreementInstallmentId"
  >,
  permissions: Pick<FinanceUiPermissions, "canEdit" | "canDelete">,
): EntryActionFlags {
  const hasPayment = e.status === "pago" || e.status === "parcial";
  return {
    settle: permissions.canEdit && settleActionLabel(e) !== null,
    history: permissions.canEdit && hasPayment,
    edit: permissions.canEdit,
    delete:
      permissions.canDelete &&
      !hasPayment &&
      e.recurrenceId == null &&
      e.agreementInstallmentId == null,
  };
}
