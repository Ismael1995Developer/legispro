"use client";

/**
 * Editores de cada assunto de Configurações. Cada um abre na própria página
 * (`/painel/configuracoes/<slug>`, ver `ConfiguracaoSecao`); a grade de cartões
 * mora em `ConfiguracoesGrade`. A lógica de cada editor é a de sempre.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  CornerDownRight,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Scale,
  Tag,
} from "lucide-react";
import type { OptionDTO } from "@/lib/config/options";
import type { TagDTO } from "@/lib/tags/types";
import OpcoesCatalogo from "@/components/painel/config/OpcoesCatalogo";
import CatalogoMoldura from "@/components/painel/config/CatalogoMoldura";
import { BRAND_COLORS } from "@/config/brand";

/* --------------------------- Tags de processos --------------------------- */

export function TagSettings() {
  const [tags, setTags] = useState<TagDTO[] | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(BRAND_COLORS.navy);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"ativas" | "arquivadas">("ativas");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/tags?includeArchived=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setTags(result?.tags ?? []))
      .catch(() => setTags([]));
  }, []);

  useEffect(() => load(), [load]);

  async function add() {
    const label = name.trim();
    if (!label) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/painel/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, color }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erro ao criar tag");
      setName("");
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao criar tag");
    } finally {
      setBusy(false);
    }
  }

  async function update(tag: TagDTO, patch: Partial<TagDTO>) {
    await fetch(`/api/painel/tags/${tag.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    load();
  }

  if (tags === null) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const visible = tags.filter((tag) => {
    if (needle && !tag.name.toLowerCase().includes(needle)) return false;
    return tab === "arquivadas" ? tag.archived : !tag.archived;
  });

  return (
    <CatalogoMoldura
      description="Marca processos (urgente, aguardando cliente, alto valor). Arquivar preserva o histórico."
      stats={[
        {
          id: "ativas",
          label: "Ativas",
          value: tags.filter((tag) => !tag.archived).length,
          icon: Tag,
          tone: "text-emerald-700",
        },
        {
          id: "arquivadas",
          label: "Arquivadas",
          value: tags.filter((tag) => tag.archived).length,
          icon: Tag,
          tone: "text-gray-500",
        },
      ]}
      tabs={[
        { id: "ativas", label: "Ativas" },
        { id: "arquivadas", label: "Arquivadas" },
      ]}
      tab={tab}
      onTab={(id) => setTab(id === "arquivadas" ? "arquivadas" : "ativas")}
      query={query}
      onQuery={setQuery}
      searchPlaceholder="Pesquisar tag..."
      action={
        adding ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void add();
            }}
          >
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="h-9 w-9 shrink-0 cursor-pointer rounded border border-gray-200"
              aria-label="Cor da nova tag"
            />
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nova tag"
              aria-label="Nova tag"
              className="w-40 rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Nova tag
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" /> Nova tag
          </button>
        )
      }
    >
      {error ? <p className="text-sm text-amber-800">{error}</p> : null}
      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">
          Nenhuma tag neste grupo.
        </p>
      ) : (
        <section className="overflow-hidden rounded-xl border border-gray-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <ChevronDown className="h-4 w-4 text-gray-500" />
            <span>
              <span className="block text-sm font-semibold text-gray-900">
                Tags de processos
              </span>
              <span className="block text-xs text-gray-500">
                {visible.length} {visible.length === 1 ? "item" : "itens"}
              </span>
            </span>
          </div>
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {visible.map((tag) => (
              <li key={tag.id} className="flex items-center gap-3 px-4 py-3">
                <CornerDownRight className="h-4 w-4 shrink-0 text-gray-300" />
                <input
                  type="color"
                  defaultValue={tag.color}
                  onBlur={(event) =>
                    event.target.value !== tag.color &&
                    update(tag, { color: event.target.value })
                  }
                  className="h-7 w-7 shrink-0 cursor-pointer rounded border border-gray-200"
                  aria-label={`Cor de ${tag.name}`}
                />
                {editing === tag.id ? (
                  <input
                    autoFocus
                    defaultValue={tag.name}
                    aria-label={`Nome de ${tag.name}`}
                    className="min-w-0 flex-1 rounded-lg border border-gray-200 px-2 py-1 text-sm"
                    onBlur={(event) => {
                      const next = event.target.value.trim();
                      if (next && next !== tag.name)
                        update(tag, { name: next });
                      setEditing(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                ) : (
                  <span
                    className={`min-w-0 flex-1 text-sm ${
                      tag.archived
                        ? "text-gray-400 line-through"
                        : "text-gray-800"
                    }`}
                  >
                    {tag.name}
                    <span className="ml-2 text-xs text-gray-400">
                      {tag.processCount} processo
                      {tag.processCount === 1 ? "" : "s"}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  className="rounded p-1.5 text-gray-400 hover:text-primary"
                  aria-label={`Editar ${tag.name}`}
                  onClick={() => setEditing(tag.id)}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    className="rounded p-1.5 text-gray-400 hover:text-primary"
                    aria-label={`Ações de ${tag.name}`}
                    onClick={() =>
                      setMenu((current) => (current === tag.id ? null : tag.id))
                    }
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {menu === tag.id ? (
                    <div className="absolute right-0 z-10 mt-1 w-36 rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-lg">
                      <button
                        type="button"
                        className="block w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                        onClick={() => {
                          void update(tag, { archived: !tag.archived });
                          setMenu(null);
                        }}
                      >
                        {tag.archived ? "Reativar" : "Arquivar"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </CatalogoMoldura>
  );
}

/* ---------------------------- Plano e extras ---------------------------- */

/**
 * Plano, recursos extras e serviços (Feature-029.5). A cobrança é da
 * LeadForge (autoridade de preço e pagamento): o cartão abre a área do
 * titular lá, com a mesma conta (mesmo e-mail) do cadastro.
 */
/* ------------------------ Importação e exportação de dados ------------------------ */

/* --------------------------- Gestão de parceiros --------------------------- */

const META_STATUS_LABELS: Record<string, string> = {
  CONNECTED: "Conectado",
  INVALID_TOKEN: "Token inválido",
  TOKEN_EXPIRED: "Token expirado",
  MISSING_PERMISSION: "Permissão insuficiente",
  ACCOUNT_NOT_FOUND: "Conta não encontrada",
  RATE_LIMITED: "Limite de requisições da Meta atingido",
  CONFIGURATION_ERROR: "Não configurado",
  UNKNOWN_ERROR: "Erro desconhecido",
};

interface MetaHealth {
  status: string;
  message?: string;
  account?: { id: string; name: string; currency: string; timezone: string };
}

interface MetaSyncLogEntry {
  account: {
    name: string | null;
    lastSyncedAt: string | null;
    lastSyncError: string | null;
  } | null;
}

export function MetaAdsCard() {
  const [health, setHealth] = useState<MetaHealth | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/painel/integracoes/meta/health").then((r) =>
        r.ok ? (r.json() as Promise<MetaHealth>) : null,
      ),
      fetch("/api/painel/integracoes/meta/sync-log?limit=1").then((r) =>
        r.ok ? (r.json() as Promise<MetaSyncLogEntry>) : null,
      ),
    ])
      .then(([h, log]) => {
        setHealth(h);
        setLastSyncedAt(log?.account?.lastSyncedAt ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/meta/sync", {
        method: "POST",
      });
      const d = await res.json();
      setMsg(
        res.ok
          ? `${d.recordsCreated} novo(s), ${d.recordsUpdated} atualizado(s).`
          : (d.error ?? "Falha ao sincronizar."),
      );
      load();
    } finally {
      setSyncing(false);
    }
  }

  const connected = health?.status === "CONNECTED";

  // Feature-031.2: a conta Meta é da plataforma, não do escritório. As rotas
  // respondem 403 ao titular comum; sem resposta, o cartão nem aparece.
  if (!loading && !health) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
          <Megaphone className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Meta Ads
            {!loading && health && (
              <span
                className={`inline-flex items-center gap-1 text-xs ${
                  connected ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {connected ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                {META_STATUS_LABELS[health.status] ?? health.status}
              </span>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Sincroniza campanhas, ad sets, ads e investimento real do Meta Ads.
            Credenciais configuradas via variável de ambiente (só leitura —
            ads_read).
          </p>
          {connected && health?.account && (
            <p className="text-xs text-gray-500 mt-0.5">
              Conta: {health.account.name} ({health.account.currency})
            </p>
          )}
          {!loading && (
            <p className="text-xs text-gray-400 mt-0.5">
              Última sincronização:{" "}
              {lastSyncedAt
                ? new Date(lastSyncedAt).toLocaleString("pt-BR")
                : "nunca"}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={sync}
          disabled={syncing || !connected}
          className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          {syncing ? "Sincronizando…" : "Sincronizar agora"}
        </button>
        {msg && <p className="text-xs text-gray-500">{msg}</p>}
      </div>
    </div>
  );
}

interface DjenOabView {
  numero: string;
  uf: string;
}

interface DjenState {
  oabs: DjenOabView[];
  limit: number;
  fonte: "config" | "escritorio";
}

/**
 * Publicações / Intimações (DJEN). Feature-042: lista de OABs; o plano inclui
 * 1 e cada OAB adicional contratada soma +1 (teto 5). Acima do limite o
 * servidor recusa (409) e o cartão oferece a contratação.
 */
export function DjenCard() {
  const [data, setData] = useState<DjenState | null>(null);
  const [oabs, setOabs] = useState<DjenOabView[]>([]);
  const [numero, setNumero] = useState("");
  const [uf, setUf] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = useCallback((d: DjenState) => {
    setData(d);
    setOabs(d.fonte === "config" ? d.oabs : []);
  }, []);

  const load = useCallback(() => {
    fetch("/api/painel/integracoes/djen")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DjenState | null) => d && apply(d))
      .catch(() => {});
  }, [apply]);
  useEffect(() => {
    load();
  }, [load]);

  const limit = data?.limit ?? 1;
  const noLimite = oabs.length >= limit;

  function add() {
    const n = numero.replace(/\D/g, "");
    const u = (uf || "RS").toUpperCase();
    if (!n) return;
    if (oabs.some((o) => o.numero === n && o.uf === u)) {
      setMsg({ ok: false, text: "Essa OAB já está na lista." });
      return;
    }
    setOabs([...oabs, { numero: n, uf: u }]);
    setNumero("");
    setUf("");
    setMsg(null);
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/djen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oabs }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        apply(body as DjenState);
        setMsg({ ok: true, text: "OABs atualizadas." });
      } else {
        setMsg({
          ok: false,
          text: body.error ?? "Não foi possível salvar as OABs.",
        });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
          <Scale className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Monitoramento de OAB{" "}
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </p>
          <p className="text-xs text-gray-500">
            Acompanha as intimações do Diário de Justiça pela OAB cadastrada.
            Elas aparecem no dashboard.
          </p>
          {data && data.fonte === "escritorio" && data.oabs[0] ? (
            <p className="text-xs text-gray-500 mt-1">
              Buscando pela{" "}
              <strong>
                OAB {data.oabs[0].numero}/{data.oabs[0].uf}
              </strong>{" "}
              <span className="text-gray-400">(padrão do escritório)</span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-xs font-medium text-gray-700">
          OABs monitoradas: {oabs.length} de {limit} do seu plano
        </p>
        {oabs.length > 0 ? (
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {oabs.map((o, i) => (
              <li
                key={`${o.uf}:${o.numero}`}
                className={`flex items-center justify-between px-3 py-2 text-sm ${
                  i >= limit ? "text-gray-400" : "text-gray-800"
                }`}
              >
                <span>
                  OAB {o.numero}/{o.uf}
                  {i >= limit ? " (fora do limite do plano)" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setOabs(oabs.filter((_, j) => j !== i))}
                  aria-label={`Remover OAB ${o.numero}/${o.uf}`}
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {noLimite ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="flex-1">
            Você chegou ao limite de OABs do plano. Cada OAB adicional soma +1
            (até 5 por escritório).
          </span>
          <Link
            href="/painel/configuracoes/upgrade-extras"
            className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:opacity-90"
          >
            Contratar OAB adicional
          </Link>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div>
            <label
              htmlFor="djen-oab-numero"
              className="block text-xs text-gray-500 mb-1"
            >
              Número OAB
            </label>
            <input
              id="djen-oab-numero"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              inputMode="numeric"
              placeholder="Ex.: 123456"
              className="w-36 px-3 py-2 rounded-lg border border-gray-200 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="djen-oab-uf"
              className="block text-xs text-gray-500 mb-1"
            >
              UF
            </label>
            <input
              id="djen-oab-uf"
              value={uf}
              onChange={(e) => setUf(e.target.value.toUpperCase())}
              maxLength={2}
              placeholder="RS"
              className="w-16 px-3 py-2 rounded-lg border border-gray-200 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={add}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Plus className="h-4 w-4" /> Adicionar OAB
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar OABs"}
        </button>
        <p className="text-xs text-gray-400">
          Sem nenhuma OAB na lista, volta à OAB do escritório.
        </p>
      </div>
      {msg && (
        <p
          role={msg.ok ? undefined : "alert"}
          className={`text-xs mt-1 ${msg.ok ? "text-emerald-600" : "text-red-700"}`}
        >
          {msg.text}
        </p>
      )}
    </div>
  );
}

interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  calendarId: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export function GoogleCard() {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/integracoes/google", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: GoogleStatus | null) => {
        if (d) setStatus(d);
      })
      .catch(() => {});
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/google/sync", {
        method: "POST",
      });
      const d = await res.json().catch(() => ({}));
      setMsg(
        res.ok
          ? `${d.created ?? 0} evento(s) enviados ao Google Agenda.`
          : (d.error ?? "Falha ao sincronizar."),
      );
      load();
    } finally {
      setSyncing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const flag = url.searchParams.get("google");
    if (!flag) return;
    url.searchParams.delete("google");
    const search = url.searchParams.toString();
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${search ? `?${search}` : ""}`,
    );
    if (flag === "ok") {
      void sync();
      return;
    }
    if (flag === "erro") {
      setMsg(
        "Não foi possível concluir a autorização no Google. Tente conectar de novo.",
      );
      return;
    }
    if (flag === "sem_credenciais") {
      setMsg("A conexão com o Google ainda não está ativada neste sistema.");
    }
  }, [sync]);

  const ready = Boolean(status?.configured);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-sky-100 text-sky-700 shrink-0">
          <CalendarClock className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Google Agenda
            {status?.connected && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> conectado
              </span>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Um clique abre o Google para autorizar a agenda deste escritório.
            Prazos e audiências passam a sincronizar com essa conta.
          </p>
          {status?.connected && (
            <p className="text-xs mt-0.5 text-gray-500">
              {status.lastSyncError
                ? status.lastSyncError
                : status.lastSyncedAt
                  ? `Última leitura: ${new Date(status.lastSyncedAt).toLocaleString("pt-BR")}`
                  : "Ainda não sincronizado."}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status === null ? (
          <span className="inline-flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </span>
        ) : ready ? (
          <a
            href="/api/painel/integracoes/google/connect"
            className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark"
          >
            {status.connected ? "Conectar de novo" : "Conectar com o Google"}
          </a>
        ) : (
          <p className="text-sm text-gray-600">
            A conexão com o Google ainda não está ativada neste sistema.
          </p>
        )}
        {status?.connected ? (
          <button
            type="button"
            onClick={() => void sync()}
            disabled={syncing}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            {syncing ? "Sincronizando…" : "Sincronizar agenda"}
          </button>
        ) : null}
      </div>
      {msg && <p className="mt-2 text-xs text-gray-600">{msg}</p>}
    </div>
  );
}

export function OptionList({ kind }: { kind: string }) {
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
    if (kind !== "area" && kind !== "payment_method") return;
    const refresh = () => load();
    window.addEventListener("legispro-office-setup", refresh);
    return () => window.removeEventListener("legispro-office-setup", refresh);
  }, [load, kind]);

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

  if (items === null) {
    return (
      <div className="flex items-center gap-2 py-4 text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </div>
    );
  }

  return (
    <OpcoesCatalogo
      kind={kind}
      items={items}
      novo={novo}
      onNovo={setNovo}
      busy={busy}
      onAdd={() => void add()}
      onToggle={(item) => void toggle(item)}
      onRename={(item, label) => void rename(item, label)}
      onRemove={(item) => void remove(item)}
    />
  );
}
