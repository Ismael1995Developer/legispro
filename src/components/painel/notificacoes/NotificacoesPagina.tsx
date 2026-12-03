"use client";

/**
 * Central de notificações do escritório (Feature-053.4): lista por categoria,
 * lida, ler todas, arquivar e preferências. O servidor decide o que a pessoa
 * recebe (preferência, validade, organização, acesso); a tela só mostra e
 * pede ações. Etapa 3C (A5): avisos jurídicos do LegisPro (Processos,
 * Publicações judiciais, Monitoramento jurídico) ao lado dos da LeadForge.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type {
  NotificationAction,
  NotificationPreferenceView,
  NotificationView,
} from "@/lib/ia/leadforge-client";
import { safePanelHref } from "@/lib/ia/panel-href";
import { ProcessIdentity } from "@/components/painel/identificacao/ProcessIdentity";
import { NOTIFICACOES_MUDOU } from "./NotificacoesBell";

const URL_BASE = "/api/painel/notificacoes";

/** Categorias da Central: as jurídicas (LegisPro, para cada pessoa) e as da
 * conta (LeadForge, só administrador). Financeiro só aparece para quem o
 * recebe. */
const CATEGORIAS: Array<{ key: string; label: string }> = [
  { key: "PROCESSOS", label: "Processos" },
  { key: "PUBLICACOES", label: "Publicações judiciais" },
  { key: "MONITORAMENTO", label: "Monitoramento jurídico" },
  { key: "SYSTEM", label: "Sistema" },
  { key: "FINANCIAL", label: "Financeiro" },
];
const ROTULO = Object.fromEntries(CATEGORIAS.map((c) => [c.key, c.label]));
/** Sempre visíveis no filtro; as demais só se vierem nas preferências. */
const FIXAS = new Set(["PROCESSOS", "PUBLICACOES", "MONITORAMENTO", "SYSTEM"]);

type Lista = {
  available: boolean;
  /** `false`: a parte da LeadForge (Financeiro e Sistema) não respondeu. */
  remoteAvailable?: boolean | null;
  items?: NotificationView[];
};
type Prefs = { available: boolean; items?: NotificationPreferenceView[] };

const botao =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-legis-ink hover:bg-gray-50 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary";

export default function NotificacoesPagina() {
  const [categoria, setCategoria] = useState("");
  const [arquivadas, setArquivadas] = useState(false);
  const [lista, setLista] = useState<Lista | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const q = new URLSearchParams({ modo: "lista" });
    if (categoria) q.set("categoria", categoria);
    if (arquivadas) q.set("arquivadas", "1");
    try {
      const res = await fetch(`${URL_BASE}?${q.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("api");
      setLista((await res.json()) as Lista);
      setErro(null);
    } catch {
      setErro("Não foi possível carregar as notificações.");
    }
  }, [categoria, arquivadas]);

  const carregarPrefs = useCallback(async () => {
    try {
      const res = await fetch(`${URL_BASE}?modo=preferencias`, {
        cache: "no-store",
      });
      if (res.ok) setPrefs((await res.json()) as Prefs);
    } catch {
      // as preferências são opcionais na tela
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);
  useEffect(() => {
    void carregarPrefs();
  }, [carregarPrefs]);

  const enviar = async (acao: NotificationAction) => {
    setOcupado(true);
    try {
      const res = await fetch(URL_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(acao),
      });
      if (!res.ok) throw new Error("api");
      window.dispatchEvent(new Event(NOTIFICACOES_MUDOU));
      await carregar();
      if (acao.acao === "preferencia") await carregarPrefs();
      setErro(null);
    } catch {
      setErro("Não foi possível concluir a ação.");
    } finally {
      setOcupado(false);
    }
  };

  const itens = lista?.items ?? [];
  const pendentes = itens.some((n) => !n.readAt);
  const recebidas = new Set(prefs?.items?.map((p) => p.category) ?? []);
  const filtros = CATEGORIAS.filter(
    (c) => FIXAS.has(c.key) || recebidas.has(c.key),
  );

  if (lista && !lista.available) {
    return (
      <p role="status" className="text-sm text-legis-muted">
        As notificações estão indisponíveis agora. Tente de novo em instantes.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="notif-titulo" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1
            id="notif-titulo"
            className="text-xl font-semibold text-legis-ink"
          >
            Notificações
          </h1>
          <button
            type="button"
            className={botao}
            disabled={ocupado || !pendentes || arquivadas}
            onClick={() => void enviar({ acao: "ler-todas" })}
          >
            Marcar todas como lidas
          </button>
        </div>

        <div
          role="group"
          aria-label="Filtrar por categoria"
          className="flex flex-wrap items-center gap-2"
        >
          {[{ key: "", label: "Todas" }, ...filtros].map((c) => (
            <button
              key={c.key || "todas"}
              type="button"
              aria-pressed={categoria === c.key}
              onClick={() => setCategoria(c.key)}
              className={`rounded-full border px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary ${
                categoria === c.key
                  ? "border-legis-navy bg-legis-navy/10 font-semibold text-legis-ink"
                  : "border-gray-300 text-legis-muted hover:bg-gray-50"
              }`}
            >
              {c.label}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-sm text-legis-ink">
            <input
              type="checkbox"
              checked={arquivadas}
              onChange={(e) => setArquivadas(e.target.checked)}
            />
            Ver arquivadas
          </label>
        </div>

        {erro ? (
          <p role="alert" className="text-sm text-red-700">
            {erro}
          </p>
        ) : null}
        {lista?.remoteAvailable === false ? (
          <p role="status" className="text-sm text-legis-muted">
            Os avisos de Sistema e Financeiro estão indisponíveis agora. Os
            avisos jurídicos continuam aqui.
          </p>
        ) : null}
        {!lista && !erro ? (
          <p role="status" className="text-sm text-legis-muted">
            Carregando…
          </p>
        ) : null}
        {lista && itens.length === 0 ? (
          <p
            role="status"
            className="rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-legis-muted"
          >
            {arquivadas
              ? "Nenhuma notificação arquivada."
              : "Nenhuma notificação por aqui."}
          </p>
        ) : null}
        {itens.length > 0 ? (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-neutral-white">
            {itens.map((n) => {
              const href = n.href ? safePanelHref(n.href) : null;
              return (
                <li
                  key={n.id}
                  className={`space-y-1 px-4 py-3 ${n.readAt ? "" : "bg-gray-50"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.readAt ? (
                      <span
                        role="img"
                        aria-label="Não lida"
                        className="h-2 w-2 rounded-full bg-secondary"
                      />
                    ) : null}
                    <span className="font-medium text-legis-ink">
                      {n.title}
                    </span>
                    <span className="rounded-full border border-gray-200 px-2 text-xs text-legis-muted">
                      {ROTULO[n.category] ?? n.category}
                    </span>
                    {n.critical ? (
                      <span className="rounded-full bg-red-50 px-2 text-xs font-semibold text-red-700">
                        Importante
                      </span>
                    ) : null}
                    <time
                      dateTime={n.createdAt}
                      className="ml-auto text-xs text-legis-muted"
                    >
                      {new Date(n.createdAt).toLocaleString("pt-BR")}
                    </time>
                  </div>
                  {n.identity ? (
                    <ProcessIdentity
                      clientName={n.identity.clientName}
                      clientAccess={n.identity.clientAccess}
                      processNumber={n.identity.processNumber}
                      pendingLabel={null}
                      className="text-sm"
                    />
                  ) : null}
                  <p className="break-words text-sm text-legis-muted">
                    {n.body}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {href ? (
                      <Link
                        href={href}
                        onClick={() =>
                          !n.readAt && void enviar({ acao: "ler", id: n.id })
                        }
                        className="rounded-lg px-2 py-1.5 text-sm font-medium text-legis-ink underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
                      >
                        Abrir
                      </Link>
                    ) : null}
                    {!n.readAt ? (
                      <button
                        type="button"
                        className={botao}
                        disabled={ocupado}
                        onClick={() => void enviar({ acao: "ler", id: n.id })}
                      >
                        Marcar como lida
                      </button>
                    ) : null}
                    {!n.archivedAt ? (
                      <button
                        type="button"
                        className={botao}
                        disabled={ocupado}
                        onClick={() =>
                          void enviar({ acao: "arquivar", id: n.id })
                        }
                      >
                        Arquivar
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {prefs?.available && prefs.items?.some((p) => !p.locked) ? (
        <section aria-labelledby="pref-titulo" className="space-y-3">
          <h2 id="pref-titulo" className="text-lg font-semibold text-legis-ink">
            O que você quer receber
          </h2>
          <p className="text-sm text-legis-muted">
            Desligar uma categoria jurídica impede os próximos avisos dela; o
            que já chegou continua aqui. Nenhum aviso é enviado por e-mail,
            WhatsApp ou SMS.
          </p>
          {prefs.items?.some((p) => p.locked) ? (
            <p className="text-sm text-legis-muted">
              Sistema e Financeiro não podem ser desligados. Avisos marcados
              como importantes chegam sempre. Promoções só chegam se você ligar.
            </p>
          ) : null}
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-neutral-white">
            {prefs.items?.map((p) => (
              <li
                key={p.category}
                className="flex items-center justify-between gap-3 px-4 py-2"
              >
                <label
                  htmlFor={`pref-${p.category}`}
                  className="text-sm font-medium text-legis-ink"
                >
                  {ROTULO[p.category] ?? p.category}
                  {p.locked ? (
                    <span className="ml-2 text-xs font-normal text-legis-muted">
                      (sempre ligada)
                    </span>
                  ) : null}
                </label>
                <input
                  id={`pref-${p.category}`}
                  type="checkbox"
                  checked={p.enabled}
                  disabled={p.locked || ocupado}
                  onChange={() =>
                    void enviar({
                      acao: "preferencia",
                      preferencia: {
                        category: p.category,
                        enabled: !p.enabled,
                      },
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
