"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  CalendarClock,
  Scale,
} from "lucide-react";
import {
  OPTION_KINDS,
  OPTION_KIND_LABELS,
  type OptionDTO,
} from "@/lib/config/options";
import { OFFICE } from "@/lib/documentos/office";

export default function ConfiguracoesHome() {
  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Configurações</h1>
        <p className="text-sm text-gray-500">
          Personalize as listas do sistema e as integrações.
        </p>
      </div>

      <Integracoes />

      {OPTION_KINDS.map((kind) => (
        <OptionList key={kind} kind={kind} />
      ))}
    </div>
  );
}

/* ----------------------------- Integrações ----------------------------- */

function Integracoes() {
  return (
    <section>
      <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400 mb-3">
        Integrações
      </h2>
      <div className="space-y-3">
        {/* DJEN — ativo */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
          <span className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
            <Scale className="w-4 h-4" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
              Publicações / Intimações (DJEN){" "}
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </p>
            <p className="text-xs text-gray-500">
              Ativo — intimações do Diário de Justiça Eletrônico Nacional pela{" "}
              {OFFICE.oab}. Aparecem no dashboard.
            </p>
          </div>
        </div>

        {/* Google Agenda — estrutura (pendente de credenciais) */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
          <span className="p-2 rounded-lg bg-sky-100 text-sky-700 shrink-0">
            <CalendarClock className="w-4 h-4" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900">Google Agenda</p>
            <p className="text-xs text-gray-500">
              Não conectado. Sincroniza prazos e audiências com o Google
              Calendar. Requer credenciais OAuth (Client ID/Secret) de um
              projeto no Google Cloud.
            </p>
          </div>
          <button
            type="button"
            disabled
            title="Disponível ao configurar as credenciais do Google"
            className="shrink-0 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-400 cursor-not-allowed"
          >
            Conectar
          </button>
        </div>
      </div>
    </section>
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
