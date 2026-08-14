"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export interface ComboboxOption {
  id: number;
  label: string;
  sublabel?: string | null;
}

const inputCls =
  "w-full rounded-lg border border-gray-200 pl-8 pr-8 py-2 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

/** Combobox de busca assíncrona (cliente/processo) — dropdown com debounce. */
export function EntityCombobox({
  value,
  onChange,
  fetchOptions,
  placeholder,
  emptyLabel = "Nenhum resultado.",
}: {
  value: ComboboxOption | null;
  onChange: (opt: ComboboxOption | null) => void;
  fetchOptions: (q: string) => Promise<ComboboxOption[]>;
  placeholder?: string;
  /** Texto exibido quando a busca não retorna opções (ex.: escopo vazio). */
  emptyLabel?: string;
}) {
  const [query, setQuery] = useState(value?.label ?? "");
  const [options, setOptions] = useState<ComboboxOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setQuery(value?.label ?? ""), [value]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const opts = await fetchOptions(query);
        if (!cancelled) setOptions(opts);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div className="relative" ref={boxRef}>
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (value) onChange(null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={inputCls}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
          }}
          aria-label="Limpar seleção"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {loading ? (
            <div className="px-3 py-2 text-xs text-gray-400">Buscando…</div>
          ) : options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">
              {emptyLabel}
            </div>
          ) : (
            options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setQuery(opt.label);
                  setOpen(false);
                }}
                className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className="text-gray-800">{opt.label}</span>
                {opt.sublabel && (
                  <span className="text-xs text-gray-400">{opt.sublabel}</span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
