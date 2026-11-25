"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface CatalogoStat {
  id: string;
  label: string;
  value: number;
  icon: LucideIcon;
  tone: string;
}

export interface CatalogoTab {
  id: string;
  label: string;
}

/**
 * Moldura clara das listas de configuração: resumo, abas e busca.
 * O tema escuro das referências fica só no protótipo.
 */
export default function CatalogoMoldura({
  description,
  action,
  stats,
  tabs,
  tab,
  onTab,
  query,
  onQuery,
  searchPlaceholder,
  children,
}: {
  description: string;
  action?: ReactNode;
  stats: CatalogoStat[];
  tabs: CatalogoTab[];
  tab: string;
  onTab: (id: string) => void;
  query: string;
  onQuery: (value: string) => void;
  searchPlaceholder: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl text-sm text-gray-600">{description}</p>
        {action}
      </div>

      <div
        className={`grid gap-3 ${stats.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
      >
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.id}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3"
            >
              <Icon className={`h-4 w-4 ${stat.tone}`} aria-hidden />
              <p className="mt-2 text-2xl font-semibold text-gray-900">
                {stat.value}
              </p>
              <p className="text-sm text-gray-500">{stat.label}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {tabs.map((item) => {
          const selected = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              className={`border-b-2 px-3 py-2 text-sm ${
                selected
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
              aria-pressed={selected}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
      />

      {children}
    </section>
  );
}
