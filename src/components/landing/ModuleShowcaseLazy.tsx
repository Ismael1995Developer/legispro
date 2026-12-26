"use client";

import dynamic from "next/dynamic";
import { MODULES } from "./content";

/**
 * O texto dos módulos vai no HTML (busca e quem não roda JavaScript). A
 * demonstração interativa, pesada, entra no lugar dele depois da hidratação.
 */
export function ModuleSummary() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {MODULES.map((item) => (
        <li
          key={item.id}
          className="rounded-2xl border border-neutral-light bg-legis-canvas p-5"
        >
          <h3 className="mb-0 text-base font-semibold text-legis-ink">
            {item.title}
          </h3>
          <span className="mt-1.5 block text-sm leading-relaxed text-legis-muted">
            {item.points.join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const ModuleShowcaseLazy = dynamic(() => import("./ModuleShowcase"), {
  ssr: false,
  loading: ModuleSummary,
});
