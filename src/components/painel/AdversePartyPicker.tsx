"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, Plus, Building2, UserSquare2 } from "lucide-react";
import { formatCpfCnpj } from "@/lib/clientes/cpf-cnpj";
import { Select } from "@/components/ui/Select";

export interface AdversePartyRef {
  id: number;
  name: string;
  type: string;
  document: string | null;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

/**
 * Seleção de partes contrárias (réus): múltiplas, reaproveitando o registro
 * existente (busca por nome/documento) ou cadastrando uma nova na hora.
 */
export default function AdversePartyPicker({
  value,
  onChange,
}: {
  value: AdversePartyRef[];
  onChange: (parties: AdversePartyRef[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdversePartyRef[]>([]);
  const [showNew, setShowNew] = useState(false);

  // Form de nova parte
  const [type, setType] = useState<"PF" | "PJ">("PJ");
  const [name, setName] = useState("");
  const [document, setDocument] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedIds = useRef<Set<number>>(new Set());
  selectedIds.current = new Set(value.map((p) => p.id));

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/painel/partes-contrarias?q=${encodeURIComponent(term)}`,
      );
      if (res.ok) {
        const d = await res.json();
        setResults(
          (d.parties as AdversePartyRef[]).filter(
            (p) => !selectedIds.current.has(p.id),
          ),
        );
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  function addParty(p: AdversePartyRef) {
    if (selectedIds.current.has(p.id)) return;
    onChange([...value, p]);
    setQuery("");
    setResults([]);
  }

  function removeParty(id: number) {
    onChange(value.filter((p) => p.id !== id));
  }

  async function createNew() {
    if (name.trim().length < 2) return;
    setSaving(true);
    try {
      const res = await fetch("/api/painel/partes-contrarias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, name, document: document || undefined }),
      });
      const d = await res.json();
      if (res.ok) {
        addParty(d.party);
        setName("");
        setDocument("");
        setShowNew(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      {/* Selecionadas */}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((p) => (
            <li
              key={p.id}
              className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-lg bg-gray-100 text-sm text-gray-800"
            >
              {p.type === "PJ" ? (
                <Building2 className="w-3.5 h-3.5 text-gray-500" />
              ) : (
                <UserSquare2 className="w-3.5 h-3.5 text-gray-500" />
              )}
              <span>{p.name}</span>
              {p.document && (
                <span className="text-xs text-gray-400">
                  {formatCpfCnpj(p.document)}
                </span>
              )}
              <button
                type="button"
                onClick={() => removeParty(p.id)}
                className="p-0.5 text-gray-400 hover:text-primary"
                aria-label="Remover"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Busca */}
      <div className="relative">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200">
          <Search className="w-4 h-4 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar parte por nome ou CPF/CNPJ…"
            className="flex-1 text-sm focus:outline-none bg-transparent"
          />
        </div>
        {results.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
            {results.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => addParty(p)}
                  className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                >
                  {p.type === "PJ" ? (
                    <Building2 className="w-4 h-4 text-gray-400" />
                  ) : (
                    <UserSquare2 className="w-4 h-4 text-gray-400" />
                  )}
                  <span className="flex-1">{p.name}</span>
                  {p.document && (
                    <span className="text-xs text-gray-400">
                      {formatCpfCnpj(p.document)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Nova parte */}
      {showNew ? (
        <div className="border border-gray-200 rounded-lg p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-2">
            <Select
              value={type}
              onChange={(e) => setType(e.target.value as "PF" | "PJ")}
              placeholder=""
            >
              <option value="PJ">Empresa</option>
              <option value="PF">Pessoa</option>
            </Select>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === "PJ" ? "Razão social" : "Nome completo"}
              className={inputClass}
            />
          </div>
          <input
            value={document}
            onChange={(e) => setDocument(e.target.value)}
            placeholder={type === "PJ" ? "CNPJ" : "CPF"}
            className={inputClass}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={createNew}
              disabled={saving || name.trim().length < 2}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> Adicionar
            </button>
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Nova parte contrária
        </button>
      )}
    </div>
  );
}
