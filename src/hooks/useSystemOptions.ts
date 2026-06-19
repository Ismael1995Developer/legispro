"use client";

import { useEffect, useState } from "react";

export interface SysOption {
  value: string;
  label: string;
}

/**
 * Lê uma lista configurável (SystemOption) do painel — ex.: áreas, tipos de
 * documento. Começa com `fallback` (listas internas) e troca pelas opções do
 * banco quando carregam. Só itens ativos.
 */
export function useSystemOptions(
  kind: string,
  fallback: SysOption[] = [],
): SysOption[] {
  const [options, setOptions] = useState<SysOption[]>(fallback);

  useEffect(() => {
    let active = true;
    fetch(`/api/painel/config/opcoes?kind=${kind}&active=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.options) && d.options.length > 0) {
          setOptions(
            d.options.map((o: { value: string; label: string }) => ({
              value: o.value,
              label: o.label,
            })),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kind]);

  return options;
}
