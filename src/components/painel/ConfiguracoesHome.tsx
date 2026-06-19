"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Eye, EyeOff } from "lucide-react";
import {
  OPTION_KINDS,
  OPTION_KIND_LABELS,
  type OptionDTO,
} from "@/lib/config/options";

export default function ConfiguracoesHome() {
  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Configurações</h1>
        <p className="text-sm text-gray-500">
          Personalize as listas do sistema. As mudanças aparecem nos formulários
          (financeiro, processos, documentos).
        </p>
      </div>
      {OPTION_KINDS.map((kind) => (
        <OptionList key={kind} kind={kind} />
      ))}
    </div>
  );
}

function OptionList({ kind }: { kind: string }) {
  const [items, setItems] = useState<OptionDTO[] | null>(null);
  const [novo, setNovo] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/painel/config/opcoes?kind=${kind}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setItems(d?.options ?? []))
      .catch(() => setItems([]));
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  async function add() {
    const label = novo.trim();
    if (!label) return;
    setBusy(true);
    try {
      const res = await fetch("/api/painel/config/opcoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, label }),
      });
      if (res.ok) {
        setNovo("");
        load();
      } else {
        alert("Não foi possível adicionar (apenas admin).");
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggle(o: OptionDTO) {
    await fetch(`/api/painel/config/opcoes/${o.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !o.active }),
    });
    load();
  }

  async function rename(o: OptionDTO, label: string) {
    if (label.trim() === o.label || !label.trim()) return;
    await fetch(`/api/painel/config/opcoes/${o.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    load();
  }

  async function remove(o: OptionDTO) {
    if (!confirm(`Remover "${o.label}"?`)) return;
    await fetch(`/api/painel/config/opcoes/${o.id}`, { method: "DELETE" });
    load();
  }

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-4">
      <h2 className="text-sm font-semibold text-gray-900 mb-3">
        {OPTION_KIND_LABELS[kind as keyof typeof OPTION_KIND_LABELS] ?? kind}
      </h2>

      {items === null ? (
        <div className="flex items-center gap-2 text-gray-400 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 mb-3">
          {items.map((o) => (
            <li key={o.id} className="flex items-center gap-2 py-2">
              <input
                defaultValue={o.label}
                onBlur={(e) => rename(o, e.target.value)}
                className={`flex-1 text-sm bg-transparent focus:outline-none focus:bg-gray-50 rounded px-2 py-1 ${
                  o.active ? "text-gray-800" : "text-gray-400 line-through"
                }`}
              />
              <button
                onClick={() => toggle(o)}
                title={o.active ? "Desativar" : "Ativar"}
                className="p-1.5 text-gray-400 hover:text-primary"
              >
                {o.active ? (
                  <Eye className="w-4 h-4" />
                ) : (
                  <EyeOff className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => remove(o)}
                title="Remover"
                className="p-1.5 text-gray-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
          {items.length === 0 && (
            <li className="text-sm text-gray-400 py-2">Nenhum item.</li>
          )}
        </ul>
      )}

      <div className="flex items-center gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Adicionar item…"
          className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
        <button
          onClick={add}
          disabled={busy || !novo.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50 transition-colors"
        >
          <Plus className="w-4 h-4" /> Adicionar
        </button>
      </div>
    </section>
  );
}
