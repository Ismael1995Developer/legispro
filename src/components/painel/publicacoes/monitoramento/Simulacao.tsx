"use client";

/**
 * Resultado da simulação das regras (somente leitura): o que as regras do
 * rascunho fariam com as publicações vinculadas recentes. Sem texto de
 * publicação nem nome de cliente: só categoria, data, etapas e um link para o
 * processo (que abre com as permissões normais).
 */

import Link from "next/link";
import { FlaskConical, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTimeBR } from "@/lib/datas";
import {
  OUTCOME_INFO,
  OUTCOME_ORDER,
  type SimulationResult,
  type SijState,
} from "./model";

export default function Simulacao({
  result,
  stale,
  running,
  categories,
  onRerun,
  onClose,
}: {
  result: SimulationResult;
  stale: boolean;
  running: boolean;
  categories: SijState["categories"];
  onRerun: () => void;
  onClose: () => void;
}) {
  const labelOf = (key: string) =>
    categories.find((c) => c.key === key)?.label ?? key;
  const total = OUTCOME_ORDER.reduce((n, o) => n + result.summary[o], 0);

  return (
    <section
      id="simulacao-regras"
      aria-labelledby="simulacao-titulo"
      className="scroll-mt-24 border-b border-gray-100 bg-gray-50/70 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="simulacao-titulo"
            className="flex items-center gap-2 text-sm font-bold text-gray-900"
          >
            <FlaskConical className="h-4 w-4 text-primary" aria-hidden />
            Simulação das regras
          </h3>
          <p className="mt-0.5 text-xs text-gray-600">
            {result.publications} publicação(ões) vinculada(s) dos últimos{" "}
            {result.days} dias. Nada foi alterado nos processos nem nas ações.
          </p>
        </div>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRerun}
            disabled={running}
            leftIcon={
              <RefreshCw
                className={`h-4 w-4 ${running ? "motion-safe:animate-spin" : ""}`}
              />
            }
            className="min-h-11"
          >
            Simular de novo
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar simulação"
            className="min-h-11 min-w-11"
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {stale && (
        <p
          role="status"
          className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900"
        >
          As regras mudaram depois desta simulação. Simule de novo para ver o
          efeito atual.
        </p>
      )}
      {!result.automationEnabled && result.summary.SUGERIRIA_BLOQUEADA > 0 && (
        <p className="mt-3 text-xs text-gray-700">
          A movimentação automática está desligada: regras automáticas aparecem
          como &quot;Viraria sugestão&quot;.
        </p>
      )}

      {total === 0 ? (
        <p className="mt-3 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700">
          Nenhuma publicação vinculada recente cai nestas regras em ações deste
          fluxo. A simulação usa só publicações recebidas pelo monitoramento
          jurídico; a consulta pública por OAB não passa pelas regras.
        </p>
      ) : (
        <>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Resumo">
            {OUTCOME_ORDER.filter((o) => result.summary[o] > 0).map((o) => (
              <li
                key={o}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${OUTCOME_INFO[o].className}`}
              >
                {OUTCOME_INFO[o].label}: {result.summary[o]}
              </li>
            ))}
          </ul>
          <ul className="mt-3 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white">
            {result.items.map((item) => (
              <li
                key={`${item.publicationId}-${item.actionId}`}
                className="grid gap-1 px-3 py-2.5 text-xs text-gray-700 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-3"
              >
                <span className="text-gray-600">
                  {formatDateTimeBR(item.availableAt)}
                </span>
                <span>
                  <strong className="font-semibold text-gray-900">
                    {labelOf(item.category)}
                  </strong>{" "}
                  · {item.fromStage} → {item.toStage} ·{" "}
                  <Link
                    href={`/painel/processos/${item.processId}`}
                    className="font-semibold text-primary underline-offset-2 hover:underline"
                  >
                    ver processo
                  </Link>
                  {item.reason && (
                    <span className="block text-gray-600">{item.reason}</span>
                  )}
                </span>
                <span
                  className={`justify-self-start rounded-full border px-2 py-0.5 text-[11px] font-semibold sm:justify-self-end ${OUTCOME_INFO[item.outcome].className}`}
                >
                  {OUTCOME_INFO[item.outcome].label}
                </span>
              </li>
            ))}
          </ul>
          {result.truncated && (
            <p className="mt-2 text-xs text-gray-600">
              Mostrando os primeiros {result.items.length} resultados; o resumo
              conta todos.
            </p>
          )}
        </>
      )}
    </section>
  );
}
