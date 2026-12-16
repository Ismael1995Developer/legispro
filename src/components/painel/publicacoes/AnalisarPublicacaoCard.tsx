"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { FileSearch, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ANALYSIS_ORIGIN_LABELS,
  type AnalysisOrigin,
  EXAMPLE_PUBLICATION_TEXT,
  MAX_ANALYSIS_TEXT,
  type PublicationAnalysis,
  RESTRICTED_CONTENT_MESSAGE,
  analyzePublicationText,
} from "@/lib/publicacoes/first-analysis";
import { PROCESS_VALUE_KIND_LABELS } from "@/lib/publicacoes/values";
import type {
  FirstValueKind,
  FirstValueOrigin,
} from "@/lib/publicacoes/first-value";

/** Só etapa e origem; falha de rede não atrapalha a tela. */
function markFirstValue(kind: FirstValueKind, origin: FirstValueOrigin) {
  void fetch("/api/painel/primeira-publicacao/evento", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, origin }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Link para criar a tarefa real: a URL leva só a chave da sugestão. */
export function taskFormHref(analysis: PublicationAnalysis): string {
  const params = new URLSearchParams({ origem: "publicacao" });
  if (analysis.sugestao) params.set("sugestao", analysis.sugestao.key);
  return `/painel/acoes/novo?${params.toString()}`;
}

/**
 * Feature-074.7: "Analisar uma publicação" na entrada do painel.
 *
 * O exemplo fictício vem primeiro e não usa OAB nem fornecedor. O texto
 * informado pela pessoa é analisado neste navegador e não é salvo nem enviado.
 * Nada vira prazo: a data fica em branco até alguém conferir.
 */
export default function AnalisarPublicacaoCard({
  consultHref,
  consultHint,
}: {
  /** Destino de "Consultar minhas publicações"; nulo = não oferecer. */
  consultHref: string | null;
  consultHint: string | null;
}) {
  const headingId = useId();
  const textareaId = useId();
  const [pasting, setPasting] = useState(false);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<{
    origin: AnalysisOrigin;
    analysis: PublicationAnalysis;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [exampleDone, setExampleDone] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  function run(origin: AnalysisOrigin, text: string) {
    const analysis = analyzePublicationText(text);
    setResult({ origin, analysis });
    setConfirming(false);
    setExampleDone(false);
    if (!analysis.restricted) markFirstValue("analysis_done", origin);
    // Leva o foco ao resultado (teclado e leitor de tela).
    requestAnimationFrame(() => resultRef.current?.focus());
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mb-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <FileSearch
          className="mt-0.5 h-5 w-5 shrink-0 text-primary"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-base font-semibold text-gray-900">
            Analisar uma publicação
          </h2>
          <p className="text-sm text-gray-600">
            Da publicação à tarefa, sem redigitar o número do processo.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          onClick={() => run("exemplo", EXAMPLE_PUBLICATION_TEXT)}
        >
          Usar exemplo fictício
        </Button>
        {consultHref && (
          <Button asChild variant="outline" className="min-h-11">
            <Link href={consultHref}>Consultar minhas publicações</Link>
          </Button>
        )}
        <Button
          variant="ghost"
          className="min-h-11"
          aria-expanded={pasting}
          aria-controls={textareaId}
          onClick={() => setPasting((open) => !open)}
        >
          Analisar um texto
        </Button>
      </div>
      {consultHref && consultHint && (
        <p className="mt-2 text-xs text-gray-500">{consultHint}</p>
      )}

      {pasting && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) run("usuario", draft);
          }}
        >
          <label
            htmlFor={textareaId}
            className="block text-sm font-medium text-gray-800"
          >
            Texto da publicação
          </label>
          <Textarea
            id={textareaId}
            value={draft}
            maxLength={MAX_ANALYSIS_TEXT}
            rows={5}
            onChange={(event) => setDraft(event.target.value)}
            aria-describedby={`${textareaId}-ajuda`}
          />
          <p id={`${textareaId}-ajuda`} className="text-xs text-gray-500">
            Use só publicação não sigilosa que você pode usar. A análise é feita
            neste navegador: o texto não é salvo nem enviado a terceiros.
          </p>
          <Button
            type="submit"
            variant="secondary"
            className="min-h-11"
            disabled={!draft.trim()}
          >
            Analisar
          </Button>
        </form>
      )}

      {result && (
        <div
          ref={resultRef}
          tabIndex={-1}
          aria-live="polite"
          className="mt-4 space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {ANALYSIS_ORIGIN_LABELS[result.origin]}
          </p>
          {result.analysis.restricted ? (
            <p className="flex items-start gap-1.5 text-sm text-gray-800">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {RESTRICTED_CONTENT_MESSAGE}
            </p>
          ) : (
            <AnalysisResult
              origin={result.origin}
              analysis={result.analysis}
              confirming={confirming}
              exampleDone={exampleDone}
              onCreate={() => setConfirming(true)}
              onCancel={() => setConfirming(false)}
              onConfirmExample={() => {
                setConfirming(false);
                setExampleDone(true);
                markFirstValue("task_confirmed", "exemplo");
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}

function AnalysisResult({
  origin,
  analysis,
  confirming,
  exampleDone,
  onCreate,
  onCancel,
  onConfirmExample,
}: {
  origin: AnalysisOrigin;
  analysis: PublicationAnalysis;
  confirming: boolean;
  exampleDone: boolean;
  onCreate: () => void;
  onCancel: () => void;
  onConfirmExample: () => void;
}) {
  const fields: Array<{ label: string; value: string; evidence?: string }> = [];
  if (analysis.cnj) fields.push({ label: "Número CNJ", ...analysis.cnj });
  if (analysis.tribunal)
    fields.push({ label: "Tribunal (pelo número)", value: analysis.tribunal });
  if (analysis.orgao) fields.push({ label: "Órgão", ...analysis.orgao });
  if (analysis.classe) fields.push({ label: "Classe", ...analysis.classe });
  if (analysis.tipoComunicacao)
    fields.push({ label: "Tipo de comunicação", ...analysis.tipoComunicacao });
  for (const date of analysis.datas)
    fields.push({ label: "Data citada no texto", ...date });
  if (analysis.audiencia)
    fields.push({
      label: "Audiência indicada",
      value: analysis.audiencia.time
        ? `${analysis.audiencia.value} às ${analysis.audiencia.time}`
        : analysis.audiencia.value,
      evidence: analysis.audiencia.evidence,
    });
  for (const item of analysis.valores)
    fields.push({
      label: PROCESS_VALUE_KIND_LABELS[item.kind],
      value: Number(item.amount).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
      evidence: item.excerpt,
    });

  return (
    <>
      <div>
        <p className="text-xs font-medium text-gray-600">Texto original</p>
        <blockquote className="mt-1 whitespace-pre-wrap border-l-2 border-gray-300 pl-3 text-sm text-gray-800">
          {analysis.text}
        </blockquote>
      </div>

      {fields.length > 0 && (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {fields.map((field, index) => (
            <div key={`${field.label}-${index}`}>
              <dt className="text-xs font-medium text-gray-600">
                {field.label}
              </dt>
              <dd className="text-gray-900">{field.value}</dd>
              {field.evidence && field.evidence !== analysis.text && (
                <dd className="text-xs text-gray-500">
                  Trecho: “{field.evidence}”
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}

      <div className="rounded-md border border-gray-200 bg-white p-3 text-sm">
        <p className="font-medium text-gray-900">
          {analysis.sugestao
            ? `Sugestão: ${analysis.sugestao.value}`
            : "Sem sugestão de tarefa: leia o texto e decida a próxima ação."}
        </p>
        {analysis.sugestao && (
          <p className="text-xs text-gray-500">
            Com base no trecho: “{analysis.sugestao.evidence}”
          </p>
        )}
        <p className="mt-2 text-gray-800">
          <span className="font-medium">Prazo a conferir</span>
          {" · "}
          <span className="text-gray-600">
            data em branco. Confira no processo antes de preencher.
          </span>
        </p>
      </div>

      {exampleDone ? (
        <p role="status" className="text-sm text-emerald-800">
          Tarefa de exemplo confirmada. Nada foi gravado nas suas atividades, na
          agenda ou nos alertas.
        </p>
      ) : confirming && origin === "exemplo" ? (
        <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">Tarefa de exemplo</p>
          <ul className="list-disc pl-5">
            <li>
              Título: {analysis.sugestao?.value ?? "Conferir a publicação"}
            </li>
            <li>Responsável: você</li>
            <li>Data: em branco (prazo a conferir)</li>
          </ul>
          <p>
            É só um exemplo: não entra nas suas atividades, na agenda nem nos
            alertas.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" onClick={onConfirmExample}>
              Confirmar tarefa de exemplo
            </Button>
            <Button variant="ghost" className="min-h-11" onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : origin === "exemplo" ? (
        <Button className="min-h-11" onClick={onCreate}>
          Conferir e criar tarefa
        </Button>
      ) : (
        <div className="space-y-1">
          <Button asChild className="min-h-11">
            <Link href={taskFormHref(analysis)}>Conferir e criar tarefa</Link>
          </Button>
          <p className="text-xs text-gray-500">
            Você escolhe o processo, o responsável e a data antes de salvar.
          </p>
        </div>
      )}
    </>
  );
}
