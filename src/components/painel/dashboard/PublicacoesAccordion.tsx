"use client";

import { useState } from "react";
import { ChevronDown, Newspaper } from "lucide-react";
import { cn } from "@/lib/utils";
import AtualizacoesProcessuais from "../AtualizacoesProcessuais";

/** Publicações/atualizações processuais movidas para o final da página, em
 * accordion recolhido por padrão (Épico 06) — a lista só é buscada
 * (montada) na primeira vez que o usuário expande, evitando a consulta
 * quando ninguém olha para essa seção (Épico 09). */
export default function PublicacoesAccordion() {
  const [expanded, setExpanded] = useState(false);
  const [everExpanded, setEverExpanded] = useState(false);

  function toggle() {
    setExpanded((value) => !value);
    setEverExpanded(true);
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 p-4 text-left"
      >
        <span className="flex items-center gap-2">
          <Newspaper className="h-4 w-4 text-primary" />
          <span>
            <span className="block text-sm font-semibold text-gray-900">
              Publicações e atualizações processuais
            </span>
            <span className="block text-xs text-gray-500">
              Movimentações, intimações e publicações dos processos — clique
              para {expanded ? "recolher" : "expandir"}
            </span>
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-gray-400 transition-transform",
            expanded && "rotate-180",
          )}
        />
      </button>
      {everExpanded && (
        <div
          className={cn(
            "border-t border-gray-100 p-4 pt-3",
            !expanded && "hidden",
          )}
        >
          <AtualizacoesProcessuais />
        </div>
      )}
    </section>
  );
}
