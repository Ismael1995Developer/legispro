"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Check,
  ChevronDown,
  CornerDownRight,
  CreditCard,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Plus,
} from "lucide-react";
import type { OptionDTO } from "@/lib/config/options";
import { OPTION_KIND_LABELS } from "@/lib/config/options";
import {
  EXPENSE_BUCKETS,
  expenseBucket,
  financeGroup,
} from "@/lib/config/finance-defaults";
import CatalogoMoldura from "./CatalogoMoldura";

type TabId = string;

const COPY: Record<
  string,
  { description: string; search: string; add: string; empty: string }
> = {
  financial_category: {
    description:
      "Receitas e despesas do escritório, separadas por grupo. Ocultar tira a categoria dos formulários e preserva o histórico.",
    search: "Pesquisar categoria...",
    add: "Nova categoria",
    empty: "Nenhuma categoria neste grupo.",
  },
  payment_method: {
    description:
      "Formas que o escritório aceita. As ocultas saem dos recebimentos. Dá para incluir outra forma.",
    search: "Pesquisar forma de pagamento...",
    add: "Nova forma",
    empty: "Nenhuma forma neste grupo.",
  },
  area: {
    description:
      "Áreas escolhidas na entrada do escritório. Elas aparecem no cadastro de processos e atendimentos.",
    search: "Pesquisar área...",
    add: "Nova área",
    empty: "Nenhuma área neste grupo.",
  },
  document_type: {
    description:
      "Tipos usados ao anexar documentos. Oculte o que o escritório não usa.",
    search: "Pesquisar tipo...",
    add: "Novo tipo",
    empty: "Nenhum tipo neste grupo.",
  },
};

export default function OpcoesCatalogo({
  kind,
  items,
  novo,
  onNovo,
  busy,
  onAdd,
  onToggle,
  onRename,
  onRemove,
}: {
  kind: string;
  items: OptionDTO[];
  novo: string;
  onNovo: (value: string) => void;
  busy: boolean;
  onAdd: () => void;
  onToggle: (item: OptionDTO) => void;
  onRename: (item: OptionDTO, label: string) => void;
  onRemove: (item: OptionDTO) => void;
}) {
  const finance = kind === "financial_category";
  const copy = COPY[kind] ?? {
    description:
      OPTION_KIND_LABELS[kind as keyof typeof OPTION_KIND_LABELS] ?? kind,
    search: "Pesquisar...",
    add: "Adicionar",
    empty: "Nenhum item neste grupo.",
  };
  const tabs = finance
    ? [
        { id: "receitas", label: "Receitas" },
        { id: "despesas", label: "Despesas" },
        { id: "inativas", label: "Inativas" },
      ]
    : [
        { id: "ativas", label: "Ativas" },
        { id: "ocultas", label: "Ocultas" },
      ];
  const [tab, setTab] = useState<TabId>(tabs[0].id);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  const needle = query.trim().toLowerCase();
  const matches = (item: OptionDTO) =>
    !needle || item.label.toLowerCase().includes(needle);

  const visible = items.filter((item) => {
    if (!matches(item)) return false;
    if (finance) {
      if (tab === "inativas") return !item.active;
      if (!item.active) return false;
      const group = financeGroup(item.value, item.label);
      if (tab === "receitas") return group === "receita";
      return group !== "receita";
    }
    return tab === "ocultas" ? !item.active : item.active;
  });

  const groups =
    finance && tab === "despesas"
      ? EXPENSE_BUCKETS.map((bucket) => ({
          id: bucket.id,
          title: bucket.title,
          items: visible.filter(
            (item) => expenseBucket(item.value) === bucket.id,
          ),
        })).filter((group) => group.items.length > 0)
      : finance && tab === "receitas" && visible.length > 0
        ? [{ id: "receitas", title: "Receitas do escritório", items: visible }]
        : visible.length
          ? [
              {
                id: "lista",
                title:
                  tab === "inativas"
                    ? "Inativas"
                    : tab === "ocultas"
                      ? "Ocultas"
                      : kind === "payment_method"
                        ? "Formas de pagamento"
                        : kind === "area"
                          ? "Áreas de atuação"
                          : "Itens",
                items: visible,
              },
            ]
          : [];

  const activeCount = (predicate: (item: OptionDTO) => boolean) =>
    items.filter(predicate).length;

  const stats = finance
    ? [
        {
          id: "receitas",
          label: "Receitas",
          value: activeCount(
            (item) =>
              item.active && financeGroup(item.value, item.label) === "receita",
          ),
          icon: ArrowDownLeft,
          tone: "text-emerald-700",
        },
        {
          id: "despesas",
          label: "Despesas",
          value: activeCount(
            (item) =>
              item.active && financeGroup(item.value, item.label) !== "receita",
          ),
          icon: ArrowUpRight,
          tone: "text-rose-700",
        },
        {
          id: "inativas",
          label: "Inativas",
          value: activeCount((item) => !item.active),
          icon: EyeOff,
          tone: "text-gray-500",
        },
      ]
    : [
        {
          id: "ativas",
          label: "Ativas",
          value: activeCount((item) => item.active),
          icon:
            kind === "area"
              ? Briefcase
              : kind === "payment_method"
                ? CreditCard
                : Check,
          tone: "text-emerald-700",
        },
        {
          id: "ocultas",
          label: "Ocultas",
          value: activeCount((item) => !item.active),
          icon: EyeOff,
          tone: "text-gray-500",
        },
      ];

  return (
    <CatalogoMoldura
      description={copy.description}
      stats={stats}
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      query={query}
      onQuery={setQuery}
      searchPlaceholder={copy.search}
      action={
        adding ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onAdd();
              if (novo.trim()) setAdding(false);
            }}
          >
            <input
              autoFocus
              value={novo}
              onChange={(event) => onNovo(event.target.value)}
              placeholder={copy.add}
              aria-label={copy.add}
              className="w-48 rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !novo.trim()}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> {copy.add}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" /> {copy.add}
          </button>
        )
      }
    >
      {groups.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">{copy.empty}</p>
      ) : (
        <div className="space-y-3">
          {groups.map((group, index) => {
            const expanded = open[group.id] ?? index === 0;
            return (
              <section
                key={group.id}
                className="overflow-hidden rounded-xl border border-gray-200"
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  aria-expanded={expanded}
                  onClick={() =>
                    setOpen((current) => ({
                      ...current,
                      [group.id]: !expanded,
                    }))
                  }
                >
                  <ChevronDown
                    className={`h-4 w-4 text-gray-500 transition-transform ${
                      expanded ? "" : "-rotate-90"
                    }`}
                  />
                  <span>
                    <span className="block text-sm font-semibold text-gray-900">
                      {group.title}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {group.items.length}{" "}
                      {group.items.length === 1 ? "item" : "itens"}
                    </span>
                  </span>
                </button>
                {expanded ? (
                  <ul className="divide-y divide-gray-100 border-t border-gray-100">
                    {group.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 px-4 py-3"
                      >
                        <CornerDownRight
                          className="h-4 w-4 shrink-0 text-gray-300"
                          aria-hidden
                        />
                        {editing === item.id ? (
                          <input
                            autoFocus
                            defaultValue={item.label}
                            aria-label={`Nome de ${item.label}`}
                            className="min-w-0 flex-1 rounded-lg border border-gray-200 px-2 py-1 text-sm"
                            onBlur={(event) => {
                              onRename(item, event.target.value);
                              setEditing(null);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.currentTarget.blur();
                              }
                            }}
                          />
                        ) : (
                          <span
                            className={`min-w-0 flex-1 text-sm ${
                              item.active
                                ? "text-gray-800"
                                : "text-gray-400 line-through"
                            }`}
                          >
                            {item.label}
                          </span>
                        )}
                        <button
                          type="button"
                          className="rounded p-1.5 text-gray-400 hover:text-primary"
                          aria-label={`Editar ${item.label}`}
                          onClick={() => setEditing(item.id)}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            className="rounded p-1.5 text-gray-400 hover:text-primary"
                            aria-label={`Ações de ${item.label}`}
                            aria-expanded={menu === item.id}
                            onClick={() =>
                              setMenu((current) =>
                                current === item.id ? null : item.id,
                              )
                            }
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                          {menu === item.id ? (
                            <div className="absolute right-0 z-10 mt-1 w-36 rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-lg">
                              <button
                                type="button"
                                className="block w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                                onClick={() => {
                                  onToggle(item);
                                  setMenu(null);
                                }}
                              >
                                {item.active ? "Ocultar" : "Mostrar"}
                              </button>
                              <button
                                type="button"
                                className="block w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                                onClick={() => {
                                  onRemove(item);
                                  setMenu(null);
                                }}
                              >
                                Remover
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </CatalogoMoldura>
  );
}
