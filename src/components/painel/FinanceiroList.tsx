"use client";

import { isAbortError, useDebouncedLoad } from "@/hooks/useDebouncedLoad";
import { Skeleton } from "@/components/ui/Loading";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleAlert,
  FileSearch,
  Loader2,
  Repeat,
  Users,
  Landmark,
  Download,
  X,
} from "lucide-react";
import { CATEGORY_LABELS, formatBRL } from "@/lib/financeiro/labels";
import type {
  EntryDetailResult,
  EntryDTO,
  EntryListResult,
  InstallmentGroupSummary,
} from "@/lib/financeiro/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterSelect } from "@/components/ui/Select";
import RentabilidadeHome from "@/components/painel/rentabilidade/RentabilidadeHome";
import PeriodFilter from "@/components/painel/PeriodFilter";
import {
  periodLabel,
  periodRange,
  type PeriodFilterState,
} from "@/lib/financeiro/period-filter";
import PanelBreadcrumbs from "@/components/painel/PanelBreadcrumbs";
import {
  FINANCE_LIST_PATH,
  FINANCE_TABS,
  FINANCE_TAB_LABELS,
  entryDetailHref,
  parseFinancePageState,
  serializeFinancePageState,
  type FinancePageState,
  type FinanceTab,
} from "@/lib/financeiro/page-state";
import {
  ENTRY_NATURES,
  ENTRY_NATURE_LABELS,
  naturesForType,
  type EntryNature,
} from "@/lib/financeiro/nature";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import {
  formatSignedBRL,
  overdueLabel,
} from "@/lib/financeiro/entry-presentation";
import type { FinanceUiPermissions } from "@/lib/financeiro/recurrence/presentation";
import type { SettlementKind } from "@/lib/financeiro/settlement-rules";
import LiquidacaoModal from "@/components/painel/LiquidacaoModal";
import {
  EntryActions,
  EntryStatusBadge,
  EntryTypeIcon,
  FinanceNoticeRegion,
  ViewEntryLink,
  type FinanceNotice,
} from "@/components/painel/FinanceEntryParts";
import { RecurrentEntryBadge } from "@/components/painel/recorrencias/RecurrenceBadges";
import FinanceOverviewSection from "@/components/painel/financeiro-overview/FinanceOverviewSection";

export default function FinanceiroList({
  permissions,
}: {
  /** Calculadas no servidor; só escondem ações. A API é a autoridade. */
  permissions: FinanceUiPermissions;
}) {
  const [data, setData] = useState<EntryListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<FinanceNotice | null>(null);
  // Aba, período, filtros e página vivem na URL (page-state.ts): voltar do
  // detalhe, recarregar ou copiar o link reabre a tela como estava. Um só
  // período comanda a tela inteira (indicadores, tabela e Rentabilidade).
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const pageState = useMemo(() => parseFinancePageState(search), [search]);
  const { tab, period, type, status, page } = pageState;
  const natureKey = (pageState.nature ?? []).join(",");
  const listQuery = serializeFinancePageState(pageState);
  const { from, to } = periodRange(period);
  // Busca: o campo responde na hora; a URL (e a consulta) seguem com atraso.
  const [q, setQ] = useState(pageState.q);
  const navigate = useCallback(
    (patch: Partial<FinancePageState>) => {
      const query = serializeFinancePageState({ ...pageState, ...patch });
      router.replace(`${pathname}?${query}`, { scroll: false });
    },
    [pageState, pathname, router],
  );
  const setPeriod = (next: PeriodFilterState) =>
    navigate({ period: next, page: 1 });
  const setPage = (next: number) => navigate({ page: next });
  useEffect(() => {
    if (q.trim() === pageState.q) return;
    const timer = setTimeout(() => navigate({ q: q.trim(), page: 1 }), 400);
    return () => clearTimeout(timer);
  }, [q, pageState.q, navigate]);
  const tabHref = (next: FinanceTab) =>
    `${FINANCE_LIST_PATH}?${serializeFinancePageState({
      ...pageState,
      tab: next,
      page: 1,
    })}`;
  // Lista e resumo por competência: só nas abas que os mostram.
  const needsList = tab === "lancamentos" || tab === "competencia";
  // Visão Geral (F4B): recarrega depois de baixa/exclusão feitas aqui. Criar,
  // cancelar e sincronizar acontecem em outras telas — ao voltar, a página
  // monta de novo e busca dados novos.
  const [overviewVersion, setOverviewVersion] = useState(0);

  // Agrupamento de parcelas (Épico 04) — parcelas carregadas sob demanda ao
  // expandir um título, reaproveitando o endpoint de detalhe já existente.
  const [expandedGroups, setExpandedGroups] = useState<
    Record<string, EntryDTO[] | undefined>
  >({});
  const [expandingGroup, setExpandingGroup] = useState<string | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!needsList) return;
      // Sem `signal` é atualização depois de uma ação: as linhas continuam na
      // tela até o servidor responder, sem piscar.
      if (signal) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (type) params.set("type", type);
        if (status) params.set("status", status);
        if (natureKey) params.set("nature", natureKey);
        if (pageState.q) params.set("q", pageState.q);
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        params.set("page", String(page));

        const res = await fetch(`/api/painel/financeiro?${params.toString()}`, {
          signal,
        });
        if (signal?.aborted) return;
        if (!res.ok) {
          setLoadError(true);
          return;
        }
        setData(await res.json());
        setLoadError(false);
        setExpandedGroups({});
      } catch (error) {
        if (!isAbortError(error)) setLoadError(true);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [needsList, type, status, natureKey, pageState.q, from, to, page],
  );

  useDebouncedLoad(load, 300);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    if (natureKey) params.set("nature", natureKey);
    if (pageState.q) params.set("q", pageState.q);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setExporting(true);
    try {
      const res = await fetch(`/api/painel/financeiro/exportar?${params}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setNotice({
          tone: "error",
          text:
            res.status === 403
              ? "Seu cargo não tem permissão para exportar o Financeiro."
              : d.error || "Não foi possível exportar.",
        });
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "financeiro-lancamentos.csv";
      link.click();
      URL.revokeObjectURL(url);
      setNotice({ tone: "success", text: "CSV exportado." });
    } catch {
      setNotice({
        tone: "error",
        text: "Sem conexão. Tente exportar de novo.",
      });
    } finally {
      setExporting(false);
    }
  };

  // Gera as recorrências que faltam (idempotente), uma vez por dia por
  // navegador. Sem permissão de criar, a rota responde 403 e nada acontece.
  useEffect(() => {
    const key = `financeiro:recorrencias-sync:${saoPauloDateKey()}`;
    if (window.localStorage.getItem(key)) return;
    fetch("/api/painel/financeiro/recorrencias/sincronizar", {
      method: "POST",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((result: { created?: number } | null) => {
        if (!result) return;
        window.localStorage.setItem(key, "1");
        if ((result.created ?? 0) > 0) {
          setOverviewVersion((v) => v + 1);
          void load();
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez ao abrir
  }, []);

  const toggleExpand = async (groupId: string, sampleEntryId: number) => {
    if (expandedGroups[groupId]) {
      setExpandedGroups((prev) => ({ ...prev, [groupId]: undefined }));
      return;
    }
    setExpandingGroup(groupId);
    try {
      const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
      if (res.ok) {
        const detail: EntryDetailResult = await res.json();
        setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
      }
    } finally {
      setExpandingGroup(null);
    }
  };

  const refreshExpandedGroup = async (
    groupId: string,
    sampleEntryId: number,
  ) => {
    const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
    if (res.ok) {
      const detail: EntryDetailResult = await res.json();
      setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
    }
  };

  // Baixa, pagamento parcial, abatimento, acréscimo e estorno: modal de
  // liquidação (histórico N por título, chave de idempotência).
  const [settling, setSettling] = useState<EntryDTO | null>(null);
  // Ao fechar um diálogo, o foco volta para o botão que o abriu.
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const rememberFocus = () => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
  };
  const restoreFocus = () => {
    const target = returnFocusRef.current;
    requestAnimationFrame(() => {
      if (target?.isConnected) target.focus();
    });
  };
  const togglePaid = (e: EntryDTO) => {
    rememberFocus();
    setSettling(e);
  };
  const closeSettlement = () => {
    setSettling(null);
    restoreFocus();
  };
  const onRecorded = (updated: EntryDTO, kind: SettlementKind) => {
    const noun = updated.type === "receita" ? "Recebimento" : "Pagamento";
    setNotice({
      tone: "success",
      text:
        kind !== "pagamento"
          ? `Registro salvo em “${updated.description}”.`
          : updated.remainingAmount > 0
            ? `${noun} parcial registrado em “${updated.description}”. Falta ${formatBRL(updated.remainingAmount)}.`
            : `${noun} de “${updated.description}” registrado.`,
    });
    closeSettlement();
  };

  const afterSettlementChange = async (e: EntryDTO) => {
    setOverviewVersion((v) => v + 1);
    await load();
    if (e.installmentGroupId)
      await refreshExpandedGroup(e.installmentGroupId, e.id);
  };

  /** Baixa antiga, sem histórico de liquidações: reabre pelo PATCH. */
  const undoLegacyPaid = async (e: EntryDTO) => {
    const { res, data, declined } = await fetchWithConfirmation(
      `/api/painel/financeiro/${e.id}`,
      { method: "PATCH", body: { paid: false } },
    );
    if (declined) return;
    if (res.ok) {
      closeSettlement();
      setNotice({ tone: "success", text: "Baixa desfeita." });
      await afterSettlementChange(e);
    } else
      setNotice({
        tone: "error",
        text:
          (data.error as string) || "Não foi possível atualizar o lançamento.",
      });
  };

  const [removing, setRemoving] = useState<EntryDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const remove = (e: EntryDTO) => {
    rememberFocus();
    setRemoveError(null);
    setRemoving(e);
  };
  const closeRemove = () => {
    setRemoving(null);
    restoreFocus();
  };
  const confirmRemove = async () => {
    if (!removing || deleting) return;
    setDeleting(true);
    setRemoveError(null);
    try {
      const res = await fetch(`/api/painel/financeiro/${removing.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        // 409 traz a orientação do domínio (ex.: lançamento pago → cancelar).
        const d = await res.json().catch(() => ({}));
        setRemoveError(
          res.status === 403
            ? "Seu cargo não tem permissão para excluir lançamentos."
            : res.status === 409 && d.error
              ? d.error
              : "Não foi possível excluir o lançamento.",
        );
        return;
      }
      setNotice({
        tone: "success",
        text: `“${removing.description}” foi excluído.`,
      });
      closeRemove();
      setOverviewVersion((v) => v + 1);
      void load();
    } catch {
      setRemoveError("Sem conexão. Tente de novo.");
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(type || status || natureKey || pageState.q);
  const clearFilters = () => {
    setQ("");
    navigate({ type: "", status: "", nature: [], q: "", page: 1 });
  };
  const rowProps = {
    expandedGroups,
    expandingGroup,
    toggleExpand,
    togglePaid,
    remove,
    permissions,
    detailHref: (id: number) => entryDetailHref(id, listQuery),
  };

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      {/* 1. Cabeçalho: onde estou, o que é a tela e as ações principais. */}
      <header className="space-y-3">
        <PanelBreadcrumbs
          items={[
            { label: "Início", href: "/painel" },
            { label: "Financeiro", href: tabHref("visao-geral") },
            { label: FINANCE_TAB_LABELS[tab] },
          ]}
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Financeiro</h1>
            <p className="text-sm text-gray-600">{periodLabel(period)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/painel/financeiro/recorrencias">
                <Repeat className="w-4 h-4" aria-hidden /> Despesas recorrentes
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/painel/financeiro/socios">
                <Users className="w-4 h-4" aria-hidden /> Sócios e retiradas
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/painel/financeiro/impostos">
                <Landmark className="w-4 h-4" aria-hidden /> Impostos
              </Link>
            </Button>
            {permissions.canCreate && (
              <Button asChild>
                <Link href="/painel/financeiro/novo">
                  <Plus className="w-4 h-4" aria-hidden /> Novo lançamento
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* 2. Período — um só para toda a tela (e para todas as abas). */}
      <div className="bg-white rounded-xl border border-gray-200 p-3">
        <PeriodFilter value={period} onChange={setPeriod} loading={loading} />
      </div>

      {/* 3. Seções — uma de cada vez (divulgação progressiva): antes, visão
          geral, 14 cards, a Rentabilidade inteira e a tabela ficavam
          empilhados na mesma página. */}
      <nav aria-label="Seções do Financeiro" className="-mb-2 overflow-x-auto">
        <ul className="flex min-w-max gap-1 border-b border-gray-200">
          {FINANCE_TABS.map((key) => (
            <li key={key}>
              <Link
                href={tabHref(key)}
                scroll={false}
                aria-current={tab === key ? "page" : undefined}
                className={`-mb-px inline-block border-b-2 px-4 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  tab === key
                    ? "border-brand-primary text-brand-primary"
                    : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900"
                }`}
              >
                {FINANCE_TAB_LABELS[key]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tab === "visao-geral" && (
        <FinanceOverviewSection
          from={from}
          to={to}
          periodKind={period.kind}
          periodLabel={periodLabel(period)}
          refreshKey={overviewVersion}
        />
      )}

      {/* 4. Por competência — outra pergunta, outro eixo: "o que é DESTE
          mês?" (competência; sem ela, o vencimento), não "o que entrou no
          caixa?". Rótulos dizem isso para não colidir com a Visão geral. */}
      {tab === "competencia" && loadError && !loading && (
        <LoadError onRetry={() => void load(new AbortController().signal)} />
      )}
      {tab === "competencia" && data && !loadError && (
        <section aria-labelledby="competencia-titulo" className="space-y-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
            <h2 id="competencia-titulo" className="font-semibold">
              Por competência · {periodLabel(period)}
            </h2>
            <p className="mt-1">
              Lançamentos que pertencem a este período pela competência (sem
              ela, pelo vencimento) — pagos em qualquer data. Para o que entrou
              e saiu do caixa neste período, use a Visão geral.
            </p>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="Previsto na competência"
                value={data.summary.periodo.previsto}
                tone="blue"
                hint="Receita do escritório que vence neste período — inclui parcela de acordo ainda não recebida."
              />
              <SummaryCard
                label="Já recebido (líquido)"
                value={data.summary.periodo.recebido}
                tone="emerald"
                hint={`Bruto recebido ${formatBRL(data.summary.periodo.brutoRecebido)} − parte dos parceiros ${formatBRL(data.summary.periodo.parceirosRecebido)}.`}
              />
              <SummaryCard
                label="A receber"
                value={data.summary.periodo.aReceber}
                tone="amber"
                hint="Vence neste período e ainda não venceu."
              />
              <SummaryCard
                label="Atrasado"
                value={data.summary.periodo.atrasado}
                tone="red"
                hint="Venceu neste período e não foi recebido."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <SummaryCard
                label="Já recebido (bruto)"
                value={data.summary.periodo.brutoRecebido}
                tone="slate"
                hint="Honorários do escritório desta competência já recebidos, antes dos parceiros (sem a parte do cliente nos acordos)."
              />
              <SummaryCard
                label="Parte dos parceiros (recebido)"
                value={data.summary.periodo.parceirosRecebido}
                tone="violet"
                hint="Proporcional ao que entrou — parcela paga em parte gera a parte proporcional."
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="Honorários brutos"
                value={data.summary.periodo.bruto}
                tone="slate"
                hint="Antes da participação dos advogados parceiros."
              />
              <SummaryCard
                label="Participação parceiros"
                value={data.summary.periodo.parceiros}
                tone="violet"
                hint="Fatia dos advogados parceiros — só transita, não é receita do escritório."
              />
              <SummaryCard
                label="Despesas da competência"
                value={data.summary.periodo.despesas}
                tone="red"
                hint={`Pela competência (sem ela, pelo vencimento). Pagas ${formatBRL(data.summary.periodo.despesasPagas)} + a pagar ${formatBRL(data.summary.periodo.despesasAPagar)}.${
                  data.summary.periodo.despesasFuturas > 0
                    ? ` Recorrências já lançadas depois do horizonte: ${formatBRL(data.summary.periodo.despesasFuturas)} (fora deste total).`
                    : ""
                }`}
              />
              <SummaryCard
                label="Saldo da competência"
                value={data.summary.periodo.saldo}
                tone="slate"
                hint="Já recebido menos despesas já pagas desta competência."
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="A receber (carteira total)"
                value={data.summary.aReceber}
                tone="amber"
                hint="Tudo que falta receber, sem recorte de período."
              />
              <SummaryCard
                label="A pagar (carteira total)"
                value={data.summary.aPagar}
                tone="red"
                hint={`Saldo em aberto, com recorrências só até o horizonte. Inclui repasses a parceiros: ${formatBRL(data.summary.aPagarRepasses)}.`}
              />
            </div>
          </div>
        </section>
      )}

      {/* 5. Rentabilidade — mesmo componente/cálculos, seguindo o período
          escolhido acima (sem seletor próprio). */}
      {tab === "rentabilidade" && (
        <RentabilidadeHome embedded period={period} />
      )}

      {/* 6/7. Lançamentos: filtros + tabela */}
      {tab === "lancamentos" && (
        <section aria-label="Lançamentos" className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FilterSelect
              aria-label="Tipo de lançamento"
              className="min-h-11 text-sm"
              placeholder="Receitas e despesas"
              value={type}
              onChange={(e) =>
                navigate({
                  type: e.target.value as FinancePageState["type"],
                  page: 1,
                })
              }
            >
              <option value="receita">Receitas</option>
              <option value="despesa">Despesas</option>
            </FilterSelect>

            <FilterSelect
              aria-label="Status do lançamento"
              className="min-h-11 text-sm"
              placeholder="Todos os status"
              value={status}
              onChange={(e) =>
                navigate({
                  status: e.target.value as FinancePageState["status"],
                  page: 1,
                })
              }
            >
              <option value="pendente">Pendentes</option>
              <option value="aberto">Carteira aberta</option>
              <option value="vencido">Vencidos</option>
              <option value="parcial">Pagos em parte</option>
              <option value="pago">Pagos</option>
              <option value="liquidado">
                Com pagamento (total ou parcial)
              </option>
              <option value="cancelado">Cancelados</option>
            </FilterSelect>

            <FilterSelect
              aria-label="Natureza do lançamento"
              className="min-h-11 text-sm"
              placeholder="Todas as naturezas"
              value={
                (pageState.nature?.length ?? 0) > 1
                  ? natureKey
                  : (pageState.nature?.[0] ?? "")
              }
              onChange={(e) =>
                navigate({
                  nature: e.target.value
                    ? (e.target.value.split(",") as EntryNature[])
                    : [],
                  page: 1,
                })
              }
            >
              {(pageState.nature?.length ?? 0) > 1 && (
                <option value={natureKey}>
                  Linha da DRE ({pageState.nature?.length} naturezas)
                </option>
              )}
              {(type ? naturesForType(type) : ENTRY_NATURES).map((n) => (
                <option key={n} value={n}>
                  {ENTRY_NATURE_LABELS[n]}
                </option>
              ))}
            </FilterSelect>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
              <div className="relative min-w-[12rem] flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
                  aria-hidden
                />
                <input
                  type="search"
                  aria-label="Buscar lançamentos por descrição ou cliente"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar por descrição ou cliente…"
                  className="min-h-11 w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
              {hasFilters && (
                <Button
                  variant="ghost"
                  className="min-h-11"
                  onClick={clearFilters}
                >
                  <X className="h-4 w-4" aria-hidden /> Limpar filtros
                </Button>
              )}
              <Button
                variant="outline"
                className="min-h-11"
                loading={exporting}
                onClick={() => void exportCsv()}
              >
                {!exporting && <Download className="h-4 w-4" aria-hidden />}
                {exporting ? "Exportando…" : "Exportar CSV"}
              </Button>
            </div>
          </div>

          {/* 7. Lançamentos */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <p role="status" className="sr-only">
              {loading
                ? "Carregando lançamentos…"
                : loadError
                  ? ""
                  : `${data?.total ?? 0} lançamentos encontrados`}
            </p>
            {loading ? (
              <EntriesSkeleton />
            ) : loadError ? (
              <LoadError
                onRetry={() => void load(new AbortController().signal)}
              />
            ) : data?.entries.length === 0 ? (
              <EmptyEntries
                filtered={hasFilters}
                onClear={clearFilters}
                canCreate={permissions.canCreate}
              />
            ) : data ? (
              <>
                {/* Tabela a partir de 1100 px (com a barra lateral, 1024 não cabe); abaixo disso, cards. */}
                <div className="hidden overflow-x-auto min-[1100px]:block">
                  <table className="w-full text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs text-gray-600">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Descrição
                        </th>
                        <th
                          scope="col"
                          className="hidden px-3 py-3 font-semibold xl:table-cell"
                        >
                          Cliente/Vínculo
                        </th>
                        <th scope="col" className="px-3 py-3 font-semibold">
                          Vencimento
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-3 text-right font-semibold"
                        >
                          Valor
                        </th>
                        <th scope="col" className="px-3 py-3 font-semibold">
                          Status
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right font-semibold"
                        >
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {renderEntries({
                        data,
                        ...rowProps,
                        Entry: EntryRow,
                        Group: GroupRow,
                      })}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-gray-200 min-[1100px]:hidden">
                  {renderEntries({
                    data,
                    ...rowProps,
                    Entry: EntryCard,
                    Group: GroupCard,
                  })}
                </ul>
              </>
            ) : null}

            {data && !loadError && data.total > data.pageSize && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-500">
                <span>
                  {data.total} lançamentos · página {data.page} de {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Página anterior"
                    disabled={page <= 1}
                    onClick={() => setPage(Math.max(1, page - 1))}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Próxima página"
                    disabled={page >= totalPages}
                    onClick={() => setPage(Math.min(totalPages, page + 1))}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
      <LiquidacaoModal
        entry={settling}
        onClose={closeSettlement}
        onChanged={(updated) => void afterSettlementChange(updated)}
        onRecorded={onRecorded}
        onUndoLegacy={(e) => void undoLegacyPaid(e)}
      />
      <ConfirmDialog
        isOpen={removing !== null}
        onClose={closeRemove}
        onConfirm={() => void confirmRemove()}
        title="Excluir lançamento"
        message={
          removing
            ? `“${removing.description}”, ${formatBRL(removing.amount)}, vencimento ${formatDateBR(removing.dueDate)}.\nEsta ação não pode ser desfeita.`
            : ""
        }
        confirmText="Excluir"
        loading={deleting}
      >
        {removeError && (
          <p role="alert" className="mt-3 text-sm text-rose-800">
            {removeError}
          </p>
        )}
      </ConfirmDialog>
      <FinanceNoticeRegion notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}

interface EntryViewProps {
  e: EntryDTO;
  indented?: boolean;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
  permissions: FinanceUiPermissions;
  /** Link do detalhe levando o estado da lista (voltar sem perder filtros). */
  detailHref?: (entryId: number) => string;
}

interface GroupViewProps {
  entry: EntryDTO;
  summary: InstallmentGroupSummary | undefined;
  expanded: boolean;
  loading: boolean;
  onToggle: () => void;
  detailHref?: (entryId: number) => string;
}

/** Percorre a página uma vez só para tabela e cards: cada título parcelado
 * vira um grupo, com as parcelas logo abaixo quando aberto. */
function renderEntries({
  data,
  expandedGroups,
  expandingGroup,
  toggleExpand,
  Entry,
  Group,
  detailHref,
  ...entryProps
}: {
  data: EntryListResult;
  expandedGroups: Record<string, EntryDTO[] | undefined>;
  expandingGroup: string | null;
  toggleExpand: (groupId: string, sampleEntryId: number) => void;
  Entry: React.ComponentType<EntryViewProps>;
  Group: React.ComponentType<GroupViewProps>;
} & Omit<EntryViewProps, "e" | "indented">) {
  const rendered = new Set<string>();
  const rows: React.ReactNode[] = [];

  for (const e of data.entries) {
    const gid = e.installmentGroupId;
    if (!gid) {
      rows.push(
        <Entry key={e.id} e={e} detailHref={detailHref} {...entryProps} />,
      );
      continue;
    }
    if (rendered.has(gid)) continue;
    rendered.add(gid);
    rows.push(
      <Group
        key={`group-${gid}`}
        entry={e}
        summary={data.groupSummaries[gid]}
        expanded={Boolean(expandedGroups[gid])}
        loading={expandingGroup === gid}
        onToggle={() => toggleExpand(gid, e.id)}
        detailHref={detailHref}
      />,
    );
    for (const parcel of expandedGroups[gid] ?? []) {
      rows.push(
        <Entry
          key={parcel.id}
          e={parcel}
          indented
          detailHref={detailHref}
          {...entryProps}
        />,
      );
    }
  }

  return rows;
}

const defaultDetailHref = (entryId: number) =>
  `${FINANCE_LIST_PATH}/${entryId}`;

const amountClass = (e: Pick<EntryDTO, "type" | "status">) =>
  `whitespace-nowrap font-semibold tabular-nums ${
    e.status === "cancelado"
      ? "text-gray-500 line-through"
      : e.type === "receita"
        ? "text-emerald-700"
        : "text-rose-800"
  }`;

const categoryLabel = (e: Pick<EntryDTO, "category">) =>
  e.category ? (CATEGORY_LABELS[e.category] ?? e.category) : null;

function ClienteVinculo({
  e,
}: {
  e: Pick<EntryDTO, "clientId" | "clientName" | "id" | "type">;
}) {
  if (e.clientId && e.clientName) {
    return (
      <Link
        href={`/painel/clientes/${e.clientId}?tab=financeiro&entryId=${e.id}`}
        className="font-medium text-primary-dark hover:underline"
      >
        {e.clientName}
      </Link>
    );
  }
  return (
    <span className="text-gray-600">
      {e.type === "despesa" ? "Escritório" : "—"}
    </span>
  );
}

function DueDate({ e }: { e: Pick<EntryDTO, "status" | "dueDate"> }) {
  const overdue = overdueLabel(e);
  return (
    <>
      <span className="whitespace-nowrap tabular-nums text-gray-700">
        {formatDateBR(e.dueDate)}
      </span>
      {overdue && (
        <span className="block whitespace-nowrap text-xs text-rose-800">
          {overdue}
        </span>
      )}
    </>
  );
}

function InstallmentTag({ e }: { e: EntryDTO }) {
  if (e.installmentTotal <= 1) return null;
  return (
    <span className="whitespace-nowrap text-xs text-gray-600">
      Parcela {e.installmentNumber}/{e.installmentTotal}
    </span>
  );
}

function StatusNote({ e }: { e: EntryDTO }) {
  const note =
    e.status === "parcial"
      ? `falta ${formatBRL(e.remainingAmount)}`
      : e.status === "pago" && e.paidAt
        ? `em ${formatDateBR(e.paidAt)}`
        : null;
  return note ? (
    <span className="mt-0.5 block whitespace-nowrap text-xs text-gray-600">
      {note}
    </span>
  ) : null;
}

/** Linha de lançamento (exportada para os testes de marcação). */
export function EntryRow({
  e,
  indented,
  togglePaid,
  remove,
  permissions,
  detailHref = defaultDetailHref,
}: EntryViewProps) {
  const category = categoryLabel(e);
  return (
    <tr
      className={`transition-colors hover:bg-gray-50 motion-reduce:transition-none ${indented ? "bg-gray-50/60" : ""}`}
    >
      <td className="px-4 py-2">
        <div className={`flex items-center gap-3 ${indented ? "pl-6" : ""}`}>
          <EntryTypeIcon type={e.type} />
          <div className="min-w-0">
            <div className="break-words text-sm font-medium text-gray-900">
              {e.description} <InstallmentTag e={e} />
              {e.recurrenceId && (
                <RecurrentEntryBadge recurrenceId={e.recurrenceId} />
              )}
            </div>
            <div className="text-xs text-gray-600">
              {category ?? "Sem categoria"}
              <span className="xl:hidden">
                {" · "}
                <ClienteVinculo e={e} />
              </span>
            </div>
          </div>
        </div>
      </td>
      <td className="hidden px-3 py-2 xl:table-cell">
        <ClienteVinculo e={e} />
      </td>
      <td className="px-3 py-2">
        <DueDate e={e} />
      </td>
      <td className="px-3 py-2 text-right">
        <span className={amountClass(e)}>{formatSignedBRL(e, e.amount)}</span>
        {e.originalAmount != null && (
          <span className="block whitespace-nowrap text-xs text-gray-600">
            original {formatBRL(e.originalAmount)}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        <EntryStatusBadge e={e} />
        <StatusNote e={e} />
      </td>
      <td className="px-4 py-2">
        <EntryActions
          e={e}
          onSettle={togglePaid}
          onRemove={remove}
          permissions={permissions}
          detailHref={detailHref(e.id)}
        />
      </td>
    </tr>
  );
}

/** O mesmo lançamento em card, para tablet e celular. */
function EntryCard({
  e,
  indented,
  togglePaid,
  remove,
  permissions,
  detailHref = defaultDetailHref,
}: EntryViewProps) {
  return (
    <li className={`space-y-3 p-4 ${indented ? "bg-gray-50/60 pl-8" : ""}`}>
      <div className="flex items-start gap-3">
        <EntryTypeIcon type={e.type} />
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-medium text-gray-900">
            {e.description} <InstallmentTag e={e} />
            {e.recurrenceId && (
              <RecurrentEntryBadge recurrenceId={e.recurrenceId} />
            )}
          </div>
          <div className="text-xs text-gray-600">
            {categoryLabel(e) ?? "Sem categoria"}
            {" · "}
            <ClienteVinculo e={e} />
          </div>
        </div>
        <div className="text-right text-sm">
          <span className={amountClass(e)}>{formatSignedBRL(e, e.amount)}</span>
          {e.originalAmount != null && (
            <span className="block whitespace-nowrap text-xs text-gray-600">
              original {formatBRL(e.originalAmount)}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-start justify-between gap-3 text-sm">
        <div>
          <span className="text-gray-600">Vencimento </span>
          <DueDate e={e} />
        </div>
        <div className="text-right">
          <EntryStatusBadge e={e} />
          <StatusNote e={e} />
        </div>
      </div>
      <EntryActions
        e={e}
        stretch
        onSettle={togglePaid}
        onRemove={remove}
        permissions={permissions}
        detailHref={detailHref(e.id)}
      />
    </li>
  );
}

function groupTotals(
  entry: EntryDTO,
  summary: InstallmentGroupSummary | undefined,
) {
  const totalCount = summary?.totalCount ?? entry.installmentTotal;
  const pendingCount = summary?.pendingCount ?? 0;
  return {
    totalCount,
    paidCount: summary?.paidCount ?? 0,
    pendingCount,
    totalAmount: summary?.totalAmount ?? entry.amount,
    settled: pendingCount === 0 && totalCount > 0,
  };
}

function GroupToggle({
  entry,
  summary,
  expanded,
  loading,
  onToggle,
}: GroupViewProps) {
  const { totalCount, paidCount, pendingCount } = groupTotals(entry, summary);
  const Chevron = loading ? Loader2 : expanded ? ChevronDown : ChevronRight;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <EntryTypeIcon type={entry.type} />
      <div className="min-w-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex min-h-11 items-center gap-1.5 text-left font-medium text-gray-900 hover:text-primary-dark"
        >
          <span className="break-words">{entry.description}</span>
          <Chevron
            className={`h-4 w-4 shrink-0 text-gray-500 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden
          />
        </button>
        <div className="text-xs text-gray-600">
          {totalCount} parcelas
          {paidCount > 0 &&
            ` · ${paidCount} ${entry.type === "receita" ? "recebida" : "paga"}${paidCount > 1 ? "s" : ""}`}
          {pendingCount > 0 && ` · ${pendingCount} em aberto`}
        </div>
      </div>
    </div>
  );
}

function GroupStatus({
  entry,
  settled,
}: {
  entry: EntryDTO;
  settled: boolean;
}) {
  return settled ? (
    <EntryStatusBadge e={{ type: entry.type, status: "pago" }} />
  ) : (
    <span className="inline-flex whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
      Em aberto
    </span>
  );
}

function GroupRow(props: GroupViewProps) {
  const { entry, summary, detailHref = defaultDetailHref } = props;
  const { totalAmount, settled } = groupTotals(entry, summary);
  return (
    <tr className="transition-colors hover:bg-gray-50 motion-reduce:transition-none">
      <td className="px-4 py-2">
        <GroupToggle {...props} />
      </td>
      <td className="hidden px-3 py-2 xl:table-cell">
        <ClienteVinculo e={entry} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-gray-700">
        {summary?.nextDueDate ? formatDateBR(summary.nextDueDate) : "—"}
      </td>
      <td className="px-3 py-2 text-right">
        <span className={amountClass({ type: entry.type, status: "pendente" })}>
          {formatSignedBRL(entry, totalAmount)}
        </span>
      </td>
      <td className="px-3 py-2">
        <GroupStatus entry={entry} settled={settled} />
      </td>
      <td className="px-4 py-2 text-right">
        <ViewEntryLink
          href={detailHref(entry.id)}
          description={entry.description}
        />
      </td>
    </tr>
  );
}

function GroupCard(props: GroupViewProps) {
  const { entry, summary, detailHref = defaultDetailHref } = props;
  const { totalAmount, settled } = groupTotals(entry, summary);
  return (
    <li className="space-y-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <GroupToggle {...props} />
        <span
          className={`pt-3 text-sm ${amountClass({ type: entry.type, status: "pendente" })}`}
        >
          {formatSignedBRL(entry, totalAmount)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-gray-600">
          {summary?.nextDueDate
            ? `Próximo vencimento ${formatDateBR(summary.nextDueDate)}`
            : ""}
        </span>
        <span className="flex items-center gap-1">
          <GroupStatus entry={entry} settled={settled} />
          <ViewEntryLink
            href={detailHref(entry.id)}
            description={entry.description}
          />
        </span>
      </div>
    </li>
  );
}

function EntriesSkeleton() {
  return (
    <div aria-hidden className="divide-y divide-gray-100">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-4">
          <Skeleton className="h-8 w-8 motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-1/4 motion-reduce:animate-none" />
          </div>
          <Skeleton className="h-4 w-20 motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <CircleAlert className="h-8 w-8 text-rose-800" aria-hidden />
      <p className="text-sm text-gray-700">
        Não foi possível carregar os lançamentos.
      </p>
      <Button variant="outline" className="min-h-11" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

function EmptyEntries({
  filtered,
  onClear,
  canCreate,
}: {
  filtered: boolean;
  onClear: () => void;
  canCreate: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <FileSearch className="h-8 w-8 text-gray-500" aria-hidden />
      <p className="text-sm text-gray-700">
        {filtered
          ? "Nenhum lançamento encontrado com esses filtros."
          : "Nenhum lançamento neste período."}
      </p>
      {filtered ? (
        <Button variant="outline" className="min-h-11" onClick={onClear}>
          Limpar filtros
        </Button>
      ) : canCreate ? (
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/painel/financeiro/novo">
            <Plus className="h-4 w-4" aria-hidden /> Novo lançamento
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

const TONE: Record<string, string> = {
  amber: "text-amber-600",
  emerald: "text-emerald-600",
  red: "text-red-600",
  slate: "text-gray-900",
  blue: "text-blue-700",
  violet: "text-violet-700",
};

function SummaryCard({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number;
  tone: string;
  /** Explica de onde vem o número — o vocabulário financeiro daqui
   * (previsto x a receber x atrasado) não é óbvio sem isso. */
  hint?: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
        {label}
      </p>
      <p className={`text-xl font-bold ${TONE[tone] || "text-gray-900"}`}>
        {formatBRL(value)}
      </p>
      {hint && (
        <p className="mt-1 text-[11px] leading-snug text-gray-400">{hint}</p>
      )}
    </div>
  );
}
