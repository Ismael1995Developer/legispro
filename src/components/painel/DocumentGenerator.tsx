"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Client, Process } from "@prisma/client";
import {
  Loader2,
  Search,
  X,
  FileSignature,
  Download,
  CheckCircle2,
} from "lucide-react";
import { buildContext, replaceVariables } from "@/lib/documentos/render";
import { downloadDocumentPdf } from "@/lib/documentos/pdf";
import { DOCUMENT_TYPE_LABELS } from "@/lib/documentos/labels";
import { DOCUMENT_VARIABLES } from "@/lib/documentos/variables";
import type { TemplateDTO, GeneratedDocDTO } from "@/lib/documentos/types";
import {
  loadFormatOptions,
  saveFormatOptions,
  DEFAULT_FORMAT,
  type DocumentFormatOptions,
} from "@/lib/documentos/format-options";
import DocumentFormatControls from "./DocumentFormatControls";

const VAR_LABEL = Object.fromEntries(
  DOCUMENT_VARIABLES.map((v) => [v.key, v.label]),
) as Record<string, string>;

interface ClientOption {
  id: number;
  name: string;
}
interface ProcessOption {
  id: number;
  processNumber: string;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

export default function DocumentGenerator({
  initialClientId,
  initialTemplateId,
}: {
  initialClientId?: number;
  initialTemplateId?: number;
}) {
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [templateId, setTemplateId] = useState<number | null>(
    initialTemplateId ?? null,
  );
  // Valores manuais para variáveis sem origem em Cliente/Processo.
  const [values, setValues] = useState<Record<string, string>>({});

  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<ClientOption[]>([]);

  const [processes, setProcesses] = useState<ProcessOption[]>([]);
  const [processId, setProcessId] = useState("");

  // Dados completos p/ o preview preenchido
  const [client, setClient] = useState<Client | null>(null);
  const [process, setProcess] = useState<Process | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<GeneratedDocDTO | null>(null);

  // Formatação do PDF (fonte, tamanho, espaçamento) — persiste em localStorage.
  const [format, setFormat] = useState<DocumentFormatOptions>(DEFAULT_FORMAT);
  useEffect(() => setFormat(loadFormatOptions()), []);
  const updateFormat = (next: DocumentFormatOptions) => {
    setFormat(next);
    saveFormatOptions(next);
  };

  const template = useMemo(
    () => templates.find((t) => t.id === templateId) ?? null,
    [templates, templateId],
  );

  // Carrega modelos ativos
  useEffect(() => {
    fetch("/api/painel/documentos/modelos?onlyActive=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setTemplates(d.templates))
      .catch(() => {});
  }, []);

  // Pré-vínculo de cliente (a partir da ficha do cliente)
  useEffect(() => {
    if (!initialClientId) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.client) {
          setClientId(d.client.id);
          setClientName(d.client.name);
        }
      })
      .catch(() => {});
  }, [initialClientId]);

  // Busca de clientes (combobox)
  useEffect(() => {
    if (clientId) return;
    const term = clientQuery.trim();
    if (!term) {
      setClientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/painel/clientes?status=active&q=${encodeURIComponent(term)}`,
      );
      if (res.ok) {
        const d = await res.json();
        setClientResults(
          d.clients.map((c: { id: number; name: string }) => ({
            id: c.id,
            name: c.name,
          })),
        );
      }
    }, 250);
    return () => clearTimeout(t);
  }, [clientQuery, clientId]);

  // Cliente completo + processos do cliente
  useEffect(() => {
    if (!clientId) {
      setClient(null);
      setProcesses([]);
      setProcessId("");
      return;
    }
    fetch(`/api/painel/clientes/${clientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.client && setClient(d.client as Client));
    fetch(`/api/painel/processos?clientId=${clientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d)
          setProcesses(
            d.processes.map((p: { id: number; processNumber: string }) => ({
              id: p.id,
              processNumber: p.processNumber,
            })),
          );
      });
  }, [clientId]);

  // Processo completo (p/ preview)
  useEffect(() => {
    if (!processId) {
      setProcess(null);
      return;
    }
    fetch(`/api/painel/processos/${processId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.process && setProcess(d.process as Process));
  }, [processId]);

  // Contexto automático (Cliente/Processo/escritório)
  const ctx = useMemo(
    () =>
      client ? buildContext(client, process) : ({} as Record<string, string>),
    [client, process],
  );

  // Variáveis do modelo SEM origem automática → preenchimento manual.
  const manualVars = useMemo(() => {
    if (!template) return [] as string[];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of template.content.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
      const key = m[1];
      if (seen.has(key)) continue;
      seen.add(key);
      if (!ctx[key]) out.push(key);
    }
    return out;
  }, [template, ctx]);

  // Preview preenchido (contexto automático + valores manuais)
  const preview = useMemo(() => {
    if (!template) return "";
    return replaceVariables(template.content, { ...ctx, ...values });
  }, [template, ctx, values]);

  function resetClient() {
    setClientId(null);
    setClientName("");
    setClientQuery("");
    setClient(null);
  }

  async function handleGenerate() {
    if (!templateId || !clientId) {
      setError("Selecione um modelo e um cliente.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/painel/documentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          clientId,
          processId: processId || undefined,
          values: Object.keys(values).length ? values : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Falha ao gerar o documento.");
        return;
      }
      const doc: GeneratedDocDTO = data.document;
      setDone(doc);
      await downloadDocumentPdf(doc.title, doc.content, format);
    } catch {
      setError("Erro de rede ao gerar o documento.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div className="flex-1">
            <h2 className="font-semibold text-emerald-900">
              Documento gerado e baixado
            </h2>
            <p className="text-sm text-emerald-800 mt-1">{done.title}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                onClick={() =>
                  void downloadDocumentPdf(done.title, done.content, format)
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
              >
                <Download className="w-4 h-4" /> Baixar PDF novamente
              </button>
              <button
                onClick={() => {
                  setDone(null);
                  setTemplateId(null);
                  resetClient();
                  setProcessId("");
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
              >
                Gerar outro
              </button>
              <Link
                href="/painel/documentos"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
              >
                Voltar aos documentos
              </Link>
            </div>
          </div>
        </div>
        <DocumentPaper content={done.content} format={format} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Formulário */}
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Modelo
          </label>
          <select
            value={templateId ?? ""}
            onChange={(e) =>
              setTemplateId(e.target.value ? Number(e.target.value) : null)
            }
            className={inputClass}
          >
            <option value="">Selecione um modelo…</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {DOCUMENT_TYPE_LABELS[t.type]} · {t.name}
              </option>
            ))}
          </select>
          {templates.length === 0 && (
            <p className="text-xs text-gray-400 mt-1">
              Nenhum modelo ativo.{" "}
              <Link
                href="/painel/documentos/modelos/novo"
                className="text-primary underline"
              >
                Criar um modelo
              </Link>
            </p>
          )}
        </div>

        {/* Cliente (combobox) */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cliente
          </label>
          {clientId ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50">
              <span className="text-sm text-gray-800">{clientName}</span>
              <button
                type="button"
                onClick={resetClient}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Trocar cliente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                  placeholder="Buscar cliente por nome…"
                  className="flex-1 text-sm focus:outline-none bg-transparent"
                />
              </div>
              {clientResults.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                  {clientResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClientId(c.id);
                          setClientName(c.name);
                          setClientResults([]);
                        }}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Processo (opcional) */}
        {clientId && processes.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Processo (opcional)
            </label>
            <select
              value={processId}
              onChange={(e) => setProcessId(e.target.value)}
              className={inputClass}
            >
              <option value="">Sem processo vinculado</option>
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.processNumber}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Campos a preencher (variáveis sem origem em Cliente/Processo) */}
        {template && manualVars.length > 0 && (
          <div className="border-t border-gray-100 pt-3 space-y-3">
            <p className="text-sm font-medium text-gray-700">
              Campos a preencher
            </p>
            {manualVars.map((key) => (
              <div key={key}>
                <label className="block text-xs text-gray-500 mb-1">
                  {VAR_LABEL[key] ?? key}
                </label>
                <input
                  value={values[key] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, [key]: e.target.value }))
                  }
                  placeholder={`{{${key}}}`}
                  className={inputClass}
                />
              </div>
            ))}
            <p className="text-xs text-gray-400">
              Os demais campos são preenchidos automaticamente pelo cadastro do
              cliente/processo.
            </p>
          </div>
        )}

        {/* Bloco reusável de formatação do PDF (fonte, tamanho, espaçamento). */}
        <DocumentFormatControls value={format} onChange={updateFormat} />

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <button
          onClick={handleGenerate}
          disabled={submitting || !templateId || !clientId}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-60 transition-colors"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileSignature className="w-4 h-4" />
          )}
          Gerar e baixar PDF
        </button>
      </div>

      {/* Preview */}
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          Pré-visualização
        </p>
        {template ? (
          <DocumentPaper content={preview} format={format} />
        ) : (
          <div className="border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-400">
            Selecione um modelo para visualizar.
          </div>
        )}
      </div>
    </div>
  );
}

/** "Folha" estilizada que mostra o conteúdo do documento. */
function DocumentPaper({
  content,
  format,
}: {
  content: string;
  format: DocumentFormatOptions;
}) {
  const fontFamily =
    format.fontFamily === "times"
      ? "Georgia, 'Times New Roman', serif"
      : format.fontFamily === "courier"
        ? "'Courier New', Courier, monospace"
        : "Helvetica, Arial, sans-serif";

  const textAlign =
    format.textAlign === "justify"
      ? "justify"
      : format.textAlign === "center"
        ? "center"
        : "left";

  return (
    <div className="mt-4 bg-white border border-gray-200 rounded-xl p-6 shadow-sm max-h-[70vh] overflow-auto">
      <pre
        className="whitespace-pre-wrap text-gray-800"
        style={{
          fontFamily,
          fontSize: `${format.bodyFontSize}px`,
          lineHeight: format.lineHeight,
          textAlign,
          textIndent: `${format.firstLineIndent}px`,
        }}
      >
        {content}
      </pre>
    </div>
  );
}
