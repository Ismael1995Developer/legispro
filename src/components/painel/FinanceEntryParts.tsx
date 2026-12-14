"use client";

/** Peças da lista de lançamentos, usadas na tabela (desktop) e nos cards
 * (tablet e celular): selo de status, ícone do tipo, ações e avisos. */
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  EllipsisVertical,
  Eye,
  History,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  entryActions,
  entryStatusLabel,
  settleActionLabel,
} from "@/lib/financeiro/entry-presentation";
import { ENTRY_STATUS_META } from "@/lib/financeiro/labels";
import type { FinanceUiPermissions } from "@/lib/financeiro/recurrence/presentation";
import type { EntryDTO } from "@/lib/financeiro/types";

const STATUS_ICON = {
  pago: CircleCheck,
  parcial: CircleDashed,
  vencido: CircleAlert,
  pendente: Clock,
  cancelado: Ban,
} as const;

/** Ícone + texto: a cor nunca é o único indicador. */
export function EntryStatusBadge({
  e,
}: {
  e: Pick<EntryDTO, "type" | "status">;
}) {
  const Icon = STATUS_ICON[e.status];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${ENTRY_STATUS_META[e.status].badge}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {entryStatusLabel(e)}
    </span>
  );
}

/** Seta entrando (receita) ou saindo (despesa). */
export function EntryTypeIcon({ type }: { type: EntryDTO["type"] }) {
  const isReceita = type === "receita";
  const Icon = isReceita ? ArrowDownLeft : ArrowUpRight;
  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
        isReceita
          ? "bg-emerald-100 text-emerald-700"
          : "bg-rose-100 text-rose-800"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      <span className="sr-only">{isReceita ? "Receita" : "Despesa"}</span>
    </span>
  );
}

const iconButtonClass =
  "inline-flex h-11 w-11 shrink-0 lg:w-9 xl:w-11 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-primary motion-reduce:transition-none";

export function ViewEntryLink({
  href,
  description,
}: {
  href: string;
  description: string;
}) {
  return (
    <span className="group relative inline-flex">
      <Link
        href={href}
        aria-label={`Ver detalhes: ${description}`}
        className={iconButtonClass}
      >
        <Eye className="h-5 w-5" aria-hidden />
      </Link>
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-xs text-white group-focus-within:block group-hover:block"
      >
        Ver detalhes
      </span>
    </span>
  );
}

const MENU_WIDTH = 224;
const menuItemClass =
  "flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm focus:outline-none";

/** Menu "⋮". Vai para o `body` em posição fixa: dentro da tabela, a rolagem
 * horizontal cortaria o menu. Teclado igual ao do menu do usuário. */
function MoreActionsMenu({
  e,
  onSettle,
  onRemove,
  permissions,
}: {
  e: EntryDTO;
  onSettle: (e: EntryDTO) => void;
  onRemove: (e: EntryDTO) => void;
  permissions: FinanceUiPermissions;
}) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const open = position !== null;
  const actions = entryActions(e, permissions);
  const itemCount = [actions.history, actions.edit, actions.delete].filter(
    Boolean,
  ).length;

  const close = (restoreFocus = false) => {
    setPosition(null);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const toggle = () => {
    if (open || !triggerRef.current) return close();
    const rect = triggerRef.current.getBoundingClientRect();
    const height = itemCount * 44 + 24;
    const fitsBelow = rect.bottom + height + 8 <= window.innerHeight;
    setPosition({
      left: Math.max(8, rect.right - MENU_WIDTH),
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - height - 4),
    });
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]')
      ?.focus({ preventScroll: true });
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      )
        setPosition(null);
    };
    const dismiss = () => setPosition(null);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close(true);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Home") items[0]?.focus();
    else if (event.key === "End") items.at(-1)?.focus();
    else {
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(current + step + items.length) % items.length]?.focus();
    }
  };

  if (itemCount === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-label={`Mais ações: ${e.description}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={iconButtonClass}
      >
        <EllipsisVertical className="h-5 w-5" aria-hidden />
      </button>
      {position &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`Ações de ${e.description}`}
            onKeyDown={onKeyDown}
            style={{ ...position, width: MENU_WIDTH }}
            className="fixed z-50 rounded-xl border border-gray-200 bg-white py-2 shadow-xl"
          >
            {actions.history && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close(true);
                  onSettle(e);
                }}
                className={`${menuItemClass} text-gray-800 hover:bg-gray-100 focus:bg-gray-100`}
              >
                <History className="h-4 w-4" aria-hidden /> Histórico e estorno
              </button>
            )}
            {actions.edit && (
              <Link
                href={`/painel/financeiro/${e.id}/editar`}
                role="menuitem"
                tabIndex={-1}
                className={`${menuItemClass} text-gray-800 hover:bg-gray-100 focus:bg-gray-100`}
              >
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </Link>
            )}
            {actions.delete && (
              <>
                {actions.edit && (
                  <div
                    role="separator"
                    className="my-1 border-t border-gray-200"
                  />
                )}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    close(true);
                    onRemove(e);
                  }}
                  className={`${menuItemClass} text-rose-800 hover:bg-rose-100 focus:bg-rose-100`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> Excluir
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

export function EntryActions({
  e,
  onSettle,
  onRemove,
  detailHref,
  permissions,
  stretch = false,
}: {
  e: EntryDTO;
  onSettle: (e: EntryDTO) => void;
  onRemove: (e: EntryDTO) => void;
  detailHref: string;
  permissions: FinanceUiPermissions;
  /** Nos cards, a ação principal ocupa a largura livre. */
  stretch?: boolean;
}) {
  const label = settleActionLabel(e);
  return (
    <div className="flex items-center justify-end gap-1 lg:gap-0 xl:gap-1">
      {label && entryActions(e, permissions).settle && (
        <Button
          variant="outline"
          onClick={() => onSettle(e)}
          aria-label={`${label}: ${e.description}`}
          className={`min-h-11 whitespace-nowrap motion-reduce:transition-none ${stretch ? "flex-1" : "lg:px-2.5 lg:text-xs xl:px-3 xl:text-sm"}`}
        >
          <CircleCheck className="h-4 w-4 shrink-0" aria-hidden />
          {label}
        </Button>
      )}
      <ViewEntryLink href={detailHref} description={e.description} />
      <MoreActionsMenu
        e={e}
        onSettle={onSettle}
        onRemove={onRemove}
        permissions={permissions}
      />
    </div>
  );
}

export interface FinanceNotice {
  tone: "success" | "error";
  text: string;
}

/** Aviso do resultado. A região existe sempre, para o leitor de tela anunciar
 * a troca. Sucesso some sozinho; erro fica até a pessoa fechar. */
export function FinanceNoticeRegion({
  notice,
  onDismiss,
}: {
  notice: FinanceNotice | null;
  onDismiss: () => void;
}) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const timer = setTimeout(() => dismissRef.current(), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const isError = notice?.tone === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex justify-center sm:left-auto sm:right-6 sm:justify-end"
    >
      {notice && (
        <div
          className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border bg-white py-1 pl-4 pr-1 text-sm text-gray-900 shadow-xl ${isError ? "border-rose-700" : "border-emerald-700"}`}
        >
          {isError ? (
            <CircleAlert
              className="h-5 w-5 shrink-0 text-rose-800"
              aria-hidden
            />
          ) : (
            <CircleCheck
              className="h-5 w-5 shrink-0 text-emerald-700"
              aria-hidden
            />
          )}
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar aviso"
            className={iconButtonClass}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
