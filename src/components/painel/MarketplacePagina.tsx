"use client";

import { useMemo, useState } from "react";
import PlanoExtrasShell from "@/components/painel/PlanoExtrasShell";
import {
  MARKETPLACE_MODULES,
  SETTINGS_TONES,
} from "@/lib/config/settings-items";
import { formatBRL } from "@/lib/landing/offer";
import type {
  MarketplaceCard,
  MarketplaceState,
} from "@/lib/marketplace/catalog";

const TABS = [
  { id: "explorar", label: "Explorar módulos" },
  { id: "meus", label: "Meus módulos" },
  { id: "incluidos", label: "Incluídos no meu plano" },
  { id: "consumo", label: "Consumo e limites" },
  { id: "historico", label: "Histórico de contratações" },
  { id: "breve", label: "Em breve" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const MODULE_TEXT: Record<string, string> = {
  "mod-essencial":
    "Clientes, agenda e usuários. A quantidade de usuários é a do plano pago.",
  "mod-processos":
    "Ficha, prazos e audiências. A cota de processos ativos é a do plano pago.",
  "mod-documentos":
    "Modelos e documentos gerados. O armazenamento em GB é o do plano pago.",
  "mod-honorarios":
    "Financeiro do escritório. Entra quando o plano contratado inclui o módulo.",
  "mod-sij":
    "Publicações dos tribunais. Incluso no Plus e no Premium; no Basic, só com o adicional pago.",
};

const STATE_LABEL: Record<MarketplaceState, string> = {
  disponivel: "Disponível",
  contratado: "Contratado",
  incluido: "Incluído no plano",
  em_breve: "Em breve",
  incompativel: "Incompatível com o plano",
  indisponivel: "Indisponível",
};

interface MarketplaceResponse {
  available: boolean;
  contractingEnabled: boolean;
  versionNumber: number | null;
  planLabel: string | null;
  cards: MarketplaceCard[];
}

function belongs(tab: TabId, card: MarketplaceCard): boolean {
  if (tab === "explorar") return card.state !== "em_breve";
  if (tab === "meus") return card.state === "contratado";
  if (tab === "incluidos") return card.state === "incluido";
  if (tab === "breve") return card.state === "em_breve";
  return false;
}

export default function MarketplacePagina() {
  return (
    <PlanoExtrasShell<MarketplaceResponse>
      titulo="Expanda as possibilidades do seu escritório."
      endpoint="/api/painel/marketplace"
    >
      {(data) => <MarketplaceConteudo data={data} />}
    </PlanoExtrasShell>
  );
}

function MarketplaceConteudo({
  data,
}: {
  data: Partial<MarketplaceResponse> & { available: boolean };
}) {
  const [tab, setTab] = useState<TabId>("explorar");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("todas");
  const [selected, setSelected] = useState<string | null>(null);
  const cards = useMemo(() => data.cards ?? [], [data.cards]);
  const categories = ["todas", ...new Set(cards.map((card) => card.category))];

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (!belongs(tab, card)) return false;
      if (category !== "todas" && card.category !== category) return false;
      if (term && !card.name.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [cards, tab, query, category]);

  const current = cards.find((card) => card.key === selected) ?? null;

  return (
    <div className="space-y-5">
      <EstruturaModulos />
      <header>
        <p className="max-w-2xl text-sm text-gray-600">
          Personalize sua experiência com módulos, ferramentas jurídicas,
          integrações e recursos adicionais.
        </p>
        <p className="mt-2 text-xs text-gray-500">
          {data.planLabel ? `Plano atual: ${data.planLabel}. ` : ""}
          {data.versionNumber ? `Oferta versão ${data.versionNumber}. ` : ""}
          {data.contractingEnabled
            ? "Contratar abre o checkout que a LeadForge já usa. Módulo sem esse caminho permanece desligado."
            : "Nenhum módulo desta lista tem checkout publicado. Esta tela não cria cobrança."}
        </p>
      </header>

      <div className="flex gap-2 overflow-x-auto" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm transition-colors duration-200 motion-reduce:transition-none ${
              tab === item.id
                ? "bg-gray-900 text-neutral-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "consumo" ? (
        <Consumo cards={cards} />
      ) : tab === "historico" ? (
        <Historico cards={cards} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pesquisar por nome"
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
            />
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
              aria-label="Categoria"
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item === "todas" ? "Todas as categorias" : item}
                </option>
              ))}
            </select>
          </div>
          {visible.length === 0 ? (
            <Empty
              title="Nenhum módulo nesta aba."
              body="Quando a Gestão SaaS publicar um módulo compatível com o plano, ele aparece aqui. Nada é cadastrado só nesta tela."
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((card) => (
                <li key={card.key}>
                  <article className="flex h-full flex-col rounded-xl border border-gray-200 bg-neutral-white p-4 motion-safe:animate-[land-rise_200ms_ease-out]">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-semibold text-gray-900">
                        {card.name}
                      </h2>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                        {STATE_LABEL[card.state]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {card.category}
                    </p>
                    {card.summary ? (
                      <p className="mt-2 text-sm text-gray-600">
                        {card.summary}
                      </p>
                    ) : null}
                    <p className="mt-3 text-sm font-medium text-gray-900">
                      {card.priceCents === null
                        ? "Sem preço avulso"
                        : `${formatBRL(card.priceCents)}/mês`}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-50"
                        onClick={() => setSelected(card.key)}
                      >
                        Conhecer o módulo
                      </button>
                      {card.purchasable && card.href ? (
                        <a
                          href={card.href}
                          className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-neutral-white"
                        >
                          Contratar
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-500"
                        >
                          Contratar
                        </button>
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {current ? (
        <aside className="rounded-xl border border-gray-200 bg-neutral-white p-4">
          <h2 className="text-lg font-semibold text-gray-900">
            {current.name}
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            {current.summary ?? "Sem descrição comercial publicada."}
          </p>
          <dl className="mt-3 space-y-1 text-sm text-gray-700">
            <div>Situação: {STATE_LABEL[current.state]}</div>
            <div>
              Mensal:{" "}
              {current.priceCents === null
                ? "não publicado"
                : formatBRL(current.priceCents)}
            </div>
            <div>
              Anual:{" "}
              {current.yearlyCents === null
                ? "não publicado"
                : formatBRL(current.yearlyCents)}
            </div>
            <div>
              Planos:{" "}
              {current.plans.length > 0 ? current.plans.join(", ") : "—"}
            </div>
            <div>
              Limites:{" "}
              {current.limits.length > 0
                ? current.limits.join(" · ")
                : "sem cota publicada"}
            </div>
          </dl>
          <p className="mt-3 text-sm text-gray-600">
            A confirmação de pagamento, a assinatura e a liberação continuam no
            fluxo já existente da LeadForge. Esta tela não ativa um módulo pago.
          </p>
        </aside>
      ) : null}
    </div>
  );
}

function EstruturaModulos() {
  return (
    <section aria-labelledby="estrutura-modulos">
      <h2
        id="estrutura-modulos"
        className="text-sm font-semibold text-gray-900"
      >
        Estrutura dos módulos
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {MARKETPLACE_MODULES.map((item) => {
          const Icone = item.icone;
          return (
            <li
              key={item.slug}
              className="rounded-xl border border-gray-200 bg-neutral-white p-4"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${SETTINGS_TONES[item.tom]}`}
                >
                  <Icone className="h-4 w-4" />
                </span>
                <h3 className="font-semibold text-gray-900">{item.titulo}</h3>
              </div>
              <p className="mt-2 text-sm text-gray-600">
                {MODULE_TEXT[item.slug]}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Consumo({ cards }: { cards: MarketplaceCard[] }) {
  const metered = cards.filter((card) => card.limits.length > 0);
  if (metered.length === 0) {
    return (
      <Empty
        title="Nenhuma cota publicada."
        body="Quando o módulo tiver limite na oferta, a cota aparece aqui. Esta tela não inventa uso."
      />
    );
  }
  return (
    <ul className="space-y-3">
      {metered.map((card) => (
        <li
          key={card.key}
          className="rounded-xl border border-gray-200 bg-neutral-white p-4"
        >
          <h2 className="font-semibold text-gray-900">{card.name}</h2>
          <ul className="mt-2 space-y-1 text-sm text-gray-700">
            {card.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-gray-500">
            O uso deste ciclo ainda não foi medido nesta tela.
          </p>
        </li>
      ))}
    </ul>
  );
}

function Historico({ cards }: { cards: MarketplaceCard[] }) {
  const hired = cards.filter((card) => card.state === "contratado");
  if (hired.length === 0) {
    return (
      <Empty
        title="Nenhuma contratação neste plano."
        body="Complementos ativos na assinatura aparecem aqui. Cancelamento continua no fluxo financeiro existente."
      />
    );
  }
  return (
    <ul className="space-y-3">
      {hired.map((card) => (
        <li
          key={card.key}
          className="rounded-xl border border-gray-200 bg-neutral-white p-4"
        >
          <h2 className="font-semibold text-gray-900">{card.name}</h2>
          <p className="mt-1 text-sm text-gray-600">
            Ativo na assinatura atual.
            {card.priceCents === null
              ? ""
              : ` ${formatBRL(card.priceCents)}/mês.`}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
      <p className="font-medium text-gray-900">{title}</p>
      <p className="mx-auto mt-1 max-w-xl text-sm text-gray-600">{body}</p>
    </div>
  );
}
