"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import type { UserTabDefinition, UserTabId } from "./user-form";

/**
 * Abas do cadastro de usuário (padrão WAI-ARIA "tabs" com ativação
 * automática): ←/→ trocam de aba, Home/End vão às pontas, só a aba ativa
 * fica no Tab. Em telas estreitas a barra rola na horizontal.
 */
export default function UserTabs({
  tabs,
  active,
  onChange,
  idPrefix,
  dirty,
  errorTab,
  counts,
}: {
  tabs: readonly UserTabDefinition[];
  active: UserTabId;
  onChange: (tab: UserTabId) => void;
  idPrefix: string;
  dirty?: Set<UserTabId>;
  errorTab?: UserTabId | null;
  counts?: Partial<Record<UserTabId, string>>;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  // Em telas estreitas a barra rola: a aba ativa sempre fica à vista
  // (inclusive quando a validação troca de aba sozinha).
  useEffect(() => {
    const index = tabs.findIndex((tab) => tab.id === active);
    refs.current[index]?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
  }, [active, tabs]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="Seções do cadastro"
      className="flex gap-0.5 overflow-x-auto border-b border-gray-200 px-2 sm:gap-1 sm:px-6"
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        const hasError = errorTab === tab.id;
        const changed = dirty?.has(tab.id);
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`relative -mb-px inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap border-b-2 px-2 text-[13px] font-semibold sm:gap-1.5 sm:px-3 sm:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary-dark ${
              selected
                ? "border-secondary text-primary"
                : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900"
            }`}
          >
            {tab.label}
            {counts?.[tab.id] ? (
              <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700">
                {counts[tab.id]}
              </span>
            ) : null}
            {hasError ? (
              <span
                className="h-2 w-2 rounded-full bg-red-600"
                aria-label="(com erro)"
                role="img"
              />
            ) : changed ? (
              <span
                className="h-2 w-2 rounded-full bg-secondary-dark"
                aria-label="(alterada)"
                role="img"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
