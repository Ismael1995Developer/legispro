"use client";

/**
 * Etapa 3A — resultado da busca pelo CNJ no formulário de novo processo.
 * Mostra o que as comunicações já recebidas informam, de onde veio cada
 * valor, o que não foi informado e as comunicações encontradas. Quem decide
 * o que fica é a pessoa: nada aqui grava sozinho.
 */

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, Loader2, Lock } from "lucide-react";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import { TERMOS } from "@/lib/ui/termos-juridicos";
import {
  SOURCED_FIELDS,
  SOURCED_FIELD_LABELS,
  describeFieldSource,
  type SourcedField,
} from "@/lib/processos/field-sources";
import type { CnjLookupResult } from "@/lib/processos/cnj-lookup";

export type ConsultaCnjEstado =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "invalid"; message: string }
  | { status: "error"; message: string }
  | { status: "done"; result: CnjLookupResult };

/** Situação de cada sugestão diante do que está no formulário. */
export type SituacaoCampo = "preenchido" | "sugestao" | "divergente";

function exibirValor(
  field: SourcedField,
  value: string,
  labels: { area: (v: string) => string; state: (v: string) => string },
): string {
  if (field === "claimValue")
    return Number(value).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  if (field === "area") return labels.area(value);
  if (field === "state") return labels.state(value);
  return value;
}

export default function ConsultaCnjPainel({
  estado,
  situacao,
  onUsar,
  vincular,
  onVincular,
  labels,
}: {
  estado: ConsultaCnjEstado;
  situacao: (field: SourcedField) => SituacaoCampo;
  onUsar: (field: SourcedField) => void;
  vincular: boolean;
  onVincular: (value: boolean) => void;
  labels: { area: (v: string) => string; state: (v: string) => string };
}) {
  if (estado.status === "idle") return null;

  if (estado.status === "loading") {
    return (
      <div
        role="status"
        className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
      >
        <Loader2 className="h-4 w-4 animate-spin" /> Consultando informações
        processuais do escritório…
      </div>
    );
  }

  if (estado.status === "invalid" || estado.status === "error") {
    return (
      <div
        role="alert"
        className={`sm:col-span-2 rounded-lg border px-3 py-2 text-sm ${
          estado.status === "invalid"
            ? "border-red-100 bg-red-50 text-red-700"
            : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
      >
        {estado.message}
      </div>
    );
  }

  const r = estado.result;

  if (r.existing) {
    return (
      <div
        role="alert"
        className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
      >
        <p className="font-medium">
          Este processo já está cadastrado no escritório.
        </p>
        {r.existing.id ? (
          <Link
            href={`/painel/processos/${r.existing.id}`}
            className="font-medium underline"
          >
            Abrir o processo
          </Link>
        ) : (
          <p>
            Ele está sob a responsabilidade de outra pessoa. Fale com quem
            administra o escritório.
          </p>
        )}
      </div>
    );
  }

  const campos = SOURCED_FIELDS.filter((field) => r.suggestions[field]);
  const doMonitoramento = r.communicationsTotal > 0;
  const semVinculo = r.communications.filter((c) => !c.linked).length;

  return (
    <div className="sm:col-span-2 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
      <div className="flex items-start gap-2">
        {doMonitoramento ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
        ) : (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
        )}
        <div>
          <p className="font-medium text-gray-900">
            {doMonitoramento
              ? `${TERMOS.informacoesProcessuais} encontradas`
              : "Nenhuma comunicação deste processo chegou ao escritório"}
          </p>
          <p className="text-xs text-gray-500">
            {doMonitoramento
              ? `Fonte: ${TERMOS.monitoramento}, com ${r.communicationsTotal} comunicaç${r.communicationsTotal === 1 ? "ão" : "ões"} já recebida${r.communicationsTotal === 1 ? "" : "s"}. ${TERMOS.ultimaAtualizacao}: ${formatDateTimeBR(r.updatedAt)}.`
              : "Preencha os dados manualmente. O que o próprio número informa aparece abaixo."}
          </p>
        </div>
      </div>

      {campos.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
          {campos.map((field) => {
            const s = r.suggestions[field]!;
            const sit = situacao(field);
            return (
              <li
                key={field}
                className="flex flex-wrap items-start justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs text-gray-500">
                    {SOURCED_FIELD_LABELS[field]}
                  </p>
                  <p className="font-medium text-gray-900 break-words">
                    {exibirValor(field, s.value, labels)}
                  </p>
                  <p className="text-xs text-gray-500">
                    {describeFieldSource(s.source, (d) => formatDateBR(d))}
                  </p>
                  {s.excerpt && (
                    <p className="mt-1 text-xs italic text-gray-500">
                      “{s.excerpt}”
                    </p>
                  )}
                </div>
                {sit === "preenchido" ? (
                  <span className="text-xs font-medium text-green-700">
                    Preenchido
                  </span>
                ) : (
                  <div className="text-right">
                    {sit === "divergente" && (
                      <p className="text-xs text-gray-500">
                        Mantido o que você preencheu
                      </p>
                    )}
                    {s.requiresConfirmation && sit === "sugestao" && (
                      <p className="text-xs text-gray-500">Confira antes</p>
                    )}
                    <button
                      type="button"
                      onClick={() => onUsar(field)}
                      className="text-xs font-medium text-primary-dark hover:underline"
                    >
                      Usar este valor
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {r.missing.length > 0 && (
        <p className="text-xs text-gray-600">
          <span className="font-medium">
            Não informado pelas fontes do escritório:
          </span>{" "}
          {r.missing.join(", ")}. Complete à mão se tiver o dado.
        </p>
      )}

      {r.hasSigilosa && (
        <p className="flex items-start gap-1.5 text-xs text-gray-700">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Há comunicação sigilosa neste processo. O conteúdo não é exibido nem
          usado para preencher campos; consulte-o no tribunal.
        </p>
      )}

      {r.communications.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-gray-700">
            Comunicações recebidas
            {r.communicationsTotal > r.communications.length
              ? ` (as ${r.communications.length} mais recentes de ${r.communicationsTotal})`
              : ""}
          </p>
          <ul className="space-y-0.5 text-xs text-gray-600">
            {r.communications.map((c) => (
              <li key={c.id}>
                {formatDateBR(c.availableAt)} · {c.categoryLabel}
                {c.sigilosa
                  ? " · comunicação sigilosa"
                  : [c.tipoComunicacao, c.orgao]
                      .filter(Boolean)
                      .map((v) => ` · ${v}`)
                      .join("")}
              </li>
            ))}
          </ul>
          <p className="flex items-start gap-1.5 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Comunicações não são prazos confirmados. Confira cada prazo antes de
            lançá-lo.
          </p>
          {semVinculo > 0 && (
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={vincular}
                onChange={(e) => onVincular(e.target.checked)}
              />
              Vincular a este processo as comunicações ainda sem processo
            </label>
          )}
        </div>
      )}
    </div>
  );
}
