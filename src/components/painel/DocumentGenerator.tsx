"use client";

/**
 * Gerador de documentos. Fluxo:
 *
 * 1. Modelo + cliente (+ processo, + advogado(a) que assina).
 * 2. O servidor devolve o que JÁ está cadastrado (`/documentos/variaveis`);
 *    a prévia cruza isso com o modelo e com o que a pessoa revisou usando o
 *    MESMO resolvedor do servidor (`document-variable-resolver.ts`).
 * 3. Prévia fiel (mesma diagramação do PDF) com pendências destacadas.
 * 4. "Emitir" grava o documento e baixa o PDF — bloqueado enquanto faltar
 *    obrigatório (o servidor confere de novo e recusa com 422).
 *    "Baixar minuta" gera um PDF marcado como MINUTA, sem gravar nada.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  FileDown,
  FileSignature,
  Loader2,
  Palette,
  Search,
  X,
} from "lucide-react";
import { DOCUMENT_TYPE_LABELS } from "@/lib/documentos/labels";
import type { GeneratedDocDTO, TemplateDTO } from "@/lib/documentos/types";
import {
  DEFAULT_FORMAT,
  loadFormatOptions,
  saveFormatOptions,
  type DocumentFormatOptions,
} from "@/lib/documentos/format-options";
import type { DocumentBranding } from "@/lib/documentos/branding";
import {
  identityFields,
  type OfficeIdentity,
} from "@/lib/documentos/identidade";
import {
  LAWYER_ORIGIN_LABELS,
  renderResolvedContent,
  resolveDocumentVariables,
  type AutoValue,
  type LawyerSource,
  type ResolvedVariable,
} from "@/lib/documentos/document-variable-resolver";
import { VARIABLE_CATEGORY_LABELS } from "@/lib/documentos/variables";
import type { LawyerOption } from "@/lib/documentos/variable-sources";
import { downloadDocumentPdf } from "@/lib/documentos/pdf";
import { Select } from "@/components/ui/Select";
import DocumentFormatControls from "./DocumentFormatControls";
import DocumentBrandingSettings from "./documentos/DocumentBrandingSettings";
import DocumentPreview from "./documentos/DocumentPreview";
import DocumentValidationSummary from "./documentos/DocumentValidationSummary";
import {
  downloadGeneratedDocument,
  useDocumentIdentity,
} from "./documentos/document-identity-client";
import { useDocumentLayout } from "./documentos/use-document-layout";

interface ClientOption {
  id: number;
  name: string;
}
interface ProcessOption {
  id: number;
  processNumber: string;
}
interface AutoData {
  auto: Record<string, AutoValue>;
  clientType: "PF" | "PJ" | null;
  lawyers: LawyerOption[];
  lawyer: LawyerSource | null;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

const STATUS_BADGE: Record<ResolvedVariable["status"], [string, string]> = {
  auto: ["Do cadastro", "bg-emerald-50 text-emerald-800"],
  manual: ["Revisado por você", "bg-sky-50 text-sky-800"],
  missing: ["Falta", "bg-amber-100 text-amber-900"],
};

export default function DocumentGenerator({
  initialClientId,
  initialTemplateId,
}: {
  initialClientId?: number;
  initialTemplateId?: number;
}) {
  const { identity, error: identityError } = useDocumentIdentity();
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [templateId, setTemplateId] = useState<number | null>(
    initialTemplateId ?? null,
  );
  /** Valores revisados/completados neste documento (o cadastro não muda). */
  const [values, setValues] = useState<Record<string, string>>({});

  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<ClientOption[]>([]);
  const [processes, setProcesses] = useState<ProcessOption[]>([]);
  const [processId, setProcessId] = useState("");
  const [lawyerKey, setLawyerKey] = useState("");

  const [autoData, setAutoData] = useState<AutoData | null>(null);
  const [autoError, setAutoError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverMissing, setServerMissing] = useState<string[]>([]);
  const [done, setDone] = useState<GeneratedDocDTO | null>(null);

  const [format, setFormat] = useState<DocumentFormatOptions>(DEFAULT_FORMAT);
  useEffect(() => setFormat(loadFormatOptions()), []);
  const updateFormat = (next: DocumentFormatOptions) => {
    setFormat(next);
    saveFormatOptions(next);
  };

  /** Personalização só deste documento; nasce do padrão do escritório. */
  const [branding, setBranding] = useState<DocumentBranding | null>(null);
  const effectiveBranding = branding ?? identity?.branding ?? null;

  const template = useMemo(
    () => templates.find((t) => t.id === templateId) ?? null,
    [templates, templateId],
  );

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

  // Processos do cliente
  useEffect(() => {
    setProcesses([]);
    setProcessId("");
    if (!clientId) return;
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
      })
      .catch(() => {});
  }, [clientId]);

  // Dados já cadastrados (servidor, com tenant/escopo/permissão).
  useEffect(() => {
    const params = new URLSearchParams();
    if (clientId) params.set("clientId", String(clientId));
    if (processId) params.set("processId", processId);
    if (lawyerKey) params.set("lawyerKey", lawyerKey);
    let alive = true;
    setAutoError(null);
    fetch(`/api/painel/documentos/variaveis?${params}`)
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) throw new Error(d?.error ?? "Falha ao buscar os dados.");
        return d as AutoData;
      })
      .then((d) => alive && setAutoData(d))
      .catch((e: Error) => alive && setAutoError(e.message));
    return () => {
      alive = false;
    };
  }, [clientId, processId, lawyerKey]);

  const resolution = useMemo(() => {
    if (!template) return null;
    return resolveDocumentVariables({
      content: template.content,
      auto: autoData?.auto ?? {},
      manual: values,
      clientType: autoData?.clientType ?? null,
    });
  }, [template, autoData, values]);

  const previewContent = useMemo(
    () =>
      template && resolution
        ? renderResolvedContent(template.content, resolution, "preview")
        : "",
    [template, resolution],
  );

  // Timbrado: identidade do escritório com quem assina ESTE documento.
  const headerIdentity = useMemo<OfficeIdentity | null>(() => {
    if (!identity) return null;
    const office = identityFields(identity.resolved);
    const name = resolution?.values.nome_advogado;
    const oab = resolution?.values.oab;
    if (name && oab) return { ...office, lawyerName: name, oab };
    if (autoData?.lawyer) {
      return {
        ...office,
        lawyerName: autoData.lawyer.name,
        oab: autoData.lawyer.oab,
      };
    }
    return office;
  }, [identity, resolution, autoData]);

  const pdfInput = useMemo(
    () =>
      template && identity && headerIdentity && effectiveBranding
        ? {
            title: template.name,
            content: previewContent,
            format,
            branding: effectiveBranding,
            identity: headerIdentity,
            logo: identity.logo,
            draft: !resolution?.canEmit,
          }
        : null,
    [
      template,
      identity,
      headerIdentity,
      effectiveBranding,
      previewContent,
      format,
      resolution,
    ],
  );
  const layout = useDocumentLayout(pdfInput);

  function resetClient() {
    setClientId(null);
    setClientName("");
    setClientQuery("");
    setValues({});
    setServerMissing([]);
  }

  function downloadDraft() {
    if (!pdfInput || !template) return;
    downloadDocumentPdf({
      ...pdfInput,
      title: `minuta-${template.name}`,
      draft: true,
    });
  }

  async function handleGenerate() {
    if (!templateId || !clientId) {
      setError("Selecione um modelo e um cliente.");
      return;
    }
    if (resolution && !resolution.canEmit) {
      setError("Complete os dados obrigatórios antes de emitir.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setServerMissing([]);
    try {
      const res = await fetch("/api/painel/documentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          clientId,
          processId: processId || undefined,
          lawyerKey: lawyerKey || undefined,
          values: Object.keys(values).length ? values : undefined,
          branding: effectiveBranding ?? undefined,
          format,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (Array.isArray(data?.missingRequired)) {
          setServerMissing(data.missingRequired);
        }
        setError(data?.error ?? "Falha ao emitir o documento.");
        return;
      }
      const doc: GeneratedDocDTO = data.document;
      setDone(doc);
      await downloadGeneratedDocument(doc);
    } catch {
      setError("Erro de rede ao emitir o documento.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <EmittedDocument
        doc={done}
        onAnother={() => {
          setDone(null);
          setTemplateId(null);
          resetClient();
        }}
      />
    );
  }

  const groups = groupVariables(resolution?.variables ?? []);
  const canEmit = Boolean(
    template && clientId && resolution?.canEmit && !submitting,
  );

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Formulário */}
      <div className="min-w-0 space-y-4">
        <div>
          <label
            htmlFor="gerador-modelo"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Modelo
          </label>
          <Select
            id="gerador-modelo"
            value={templateId ?? ""}
            onChange={(e) => {
              setTemplateId(e.target.value ? Number(e.target.value) : null);
              setServerMissing([]);
            }}
            placeholder="Selecione um modelo…"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {DOCUMENT_TYPE_LABELS[t.type]} · {t.name}
              </option>
            ))}
          </Select>
          {templates.length === 0 && (
            <p className="mt-1 text-xs text-gray-500">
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
          <label
            htmlFor="gerador-cliente"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Cliente
          </label>
          {clientId ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              <span className="text-sm text-gray-800">{clientName}</span>
              <button
                type="button"
                onClick={resetClient}
                className="text-gray-500 hover:text-gray-700"
                aria-label="Trocar cliente"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2">
                <Search className="h-4 w-4 text-gray-400" aria-hidden="true" />
                <input
                  id="gerador-cliente"
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                  placeholder="Buscar cliente por nome…"
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                  autoComplete="off"
                />
              </div>
              {clientResults.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {clientResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClientId(c.id);
                          setClientName(c.name);
                          setClientResults([]);
                          setValues({});
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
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

        {clientId && processes.length > 0 && (
          <div>
            <label
              htmlFor="gerador-processo"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Processo (opcional)
            </label>
            <Select
              id="gerador-processo"
              value={processId}
              onChange={(e) => setProcessId(e.target.value)}
              placeholder="Sem processo vinculado"
            >
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.processNumber}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div>
          <label
            htmlFor="gerador-advogado"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Advogado(a) que assina
          </label>
          <Select
            id="gerador-advogado"
            value={lawyerKey}
            onChange={(e) => setLawyerKey(e.target.value)}
            placeholder="Automático (responsável ou padrão do escritório)"
          >
            {(autoData?.lawyers ?? []).map((l) => (
              <option key={l.key} value={l.key}>
                {l.name} · {l.oab}
              </option>
            ))}
          </Select>
          <p className="mt-1 text-xs text-gray-600">
            {autoData?.lawyer
              ? `${autoData.lawyer.name} (${autoData.lawyer.oab}) — ${LAWYER_ORIGIN_LABELS[autoData.lawyer.origin].toLowerCase()}.`
              : "Ninguém com OAB encontrado: escolha acima ou preencha nome e OAB abaixo."}
          </p>
        </div>

        {(autoError || identityError) && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {autoError ?? identityError}
          </p>
        )}

        {template && resolution && (
          <section
            aria-labelledby="gerador-campos"
            className="space-y-3 border-t border-gray-100 pt-3"
          >
            <h2
              id="gerador-campos"
              className="text-sm font-medium text-gray-800"
            >
              Revisar e completar
            </h2>
            <DocumentValidationSummary
              resolution={resolution}
              serverMissing={serverMissing}
            />
            {groups.map(([category, vars]) => (
              <fieldset key={category} className="space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {category === "personalizada"
                    ? "Campos deste modelo"
                    : VARIABLE_CATEGORY_LABELS[category]}
                </legend>
                {vars.map((v) => (
                  <VariableField
                    key={v.key}
                    variable={v}
                    value={values[v.key] ?? ""}
                    onChange={(next) =>
                      setValues((cur) => {
                        const copy = { ...cur };
                        if (next) copy[v.key] = next;
                        else delete copy[v.key];
                        return copy;
                      })
                    }
                  />
                ))}
              </fieldset>
            ))}
          </section>
        )}

        {identity && effectiveBranding && (
          <details className="rounded-xl border border-gray-200 bg-white">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium text-gray-700">
              <Palette className="h-4 w-4 text-primary" aria-hidden="true" />
              Identidade visual deste documento
            </summary>
            <div className="space-y-3 border-t border-gray-100 px-4 pt-3 pb-4">
              <p className="text-xs text-gray-600">
                Ajuste só este documento. O padrão do escritório fica em
                Configurações → Documentos e identidade visual.
              </p>
              <DocumentBrandingSettings
                value={effectiveBranding}
                onChange={setBranding}
                hasLogo={Boolean(identity.logo)}
                idPrefix="documento"
              />
              {branding && (
                <button
                  type="button"
                  onClick={() => setBranding(null)}
                  className="text-xs text-primary underline"
                >
                  Voltar ao padrão do escritório
                </button>
              )}
            </div>
          </details>
        )}

        <DocumentFormatControls value={format} onChange={updateFormat} />

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleGenerate}
            disabled={!canEmit}
            aria-describedby={
              template && !resolution?.canEmit ? "gerador-bloqueio" : undefined
            }
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSignature className="h-4 w-4" />
            )}
            Emitir e baixar PDF
          </button>
          <button
            type="button"
            onClick={downloadDraft}
            disabled={!pdfInput}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            Baixar minuta
          </button>
        </div>
        {template && resolution && !resolution.canEmit && (
          <p id="gerador-bloqueio" className="text-xs text-gray-600">
            A emissão definitiva libera quando os dados obrigatórios estiverem
            completos. A minuta sai marcada e não é gravada.
          </p>
        )}
      </div>

      {/* Prévia */}
      <div className="min-w-0">
        <p className="mb-1 text-sm font-medium text-gray-700">
          Pré-visualização
        </p>
        {template && layout && identity ? (
          <div className="max-h-[80vh] overflow-auto rounded-xl bg-gray-100 p-3">
            <DocumentPreview
              layout={layout}
              logoUrl={identity.logo?.dataUrl ?? null}
            />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
            {template ? "Carregando…" : "Selecione um modelo para visualizar."}
          </div>
        )}
      </div>
    </div>
  );
}

function groupVariables(
  vars: ResolvedVariable[],
): [ResolvedVariable["category"], ResolvedVariable[]][] {
  const order: ResolvedVariable["category"][] = [
    "personalizada",
    "cliente",
    "processo",
    "honorarios",
    "advogado",
    "escritorio",
    "sistema",
  ];
  const map = new Map<ResolvedVariable["category"], ResolvedVariable[]>();
  for (const v of vars) {
    const list = map.get(v.category) ?? [];
    list.push(v);
    map.set(v.category, list);
  }
  return order
    .filter((c) => map.has(c))
    .map((c) => {
      // Pendências primeiro dentro de cada grupo.
      const list = map.get(c)!;
      return [
        c,
        [...list].sort(
          (a, b) =>
            Number(b.status === "missing") - Number(a.status === "missing"),
        ),
      ];
    });
}

function VariableField({
  variable: v,
  value,
  onChange,
}: {
  variable: ResolvedVariable;
  value: string;
  onChange: (value: string) => void;
}) {
  const [label, badge] = STATUS_BADGE[v.status];
  const id = `campo-${v.key}`;
  const helpId = `${id}-ajuda`;
  return (
    <div id={`${id}-bloco`} className="scroll-mt-24">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs text-gray-700">
          {v.label}
          {v.required ? (
            <span className="text-amber-800" aria-label="obrigatório">
              {" "}
              *
            </span>
          ) : (
            <span className="text-gray-500"> (opcional)</span>
          )}
        </label>
        <span className={`rounded px-1.5 py-0.5 text-[11px] ${badge}`}>
          {label}
        </span>
      </div>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={v.autoValue || `{{${v.key}}}`}
        aria-invalid={v.status === "missing" && v.required ? true : undefined}
        aria-describedby={helpId}
        className={`${inputClass} scroll-mt-24 ${v.status === "missing" && v.required ? "border-amber-400" : ""}`}
      />
      <p id={helpId} className="mt-0.5 text-[11px] text-gray-600">
        {v.status === "auto" && v.sourceLabel
          ? `${v.sourceLabel}. Digite só se quiser outro valor neste documento.`
          : v.status === "manual" && v.autoValue
            ? `Cadastro: ${v.autoValue}. Apague para voltar a ele.`
            : v.description}
      </p>
    </div>
  );
}

function EmittedDocument({
  doc,
  onAnother,
}: {
  doc: GeneratedDocDTO;
  onAnother: () => void;
}) {
  const { identity } = useDocumentIdentity();
  const layout = useDocumentLayout(
    identity && doc.layout
      ? {
          title: doc.title,
          content: doc.content,
          format: doc.layout.format,
          branding: doc.layout.branding,
          identity: doc.layout.identity,
          logo: identity.logo,
        }
      : null,
  );
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
        <div className="flex-1">
          <h2 className="font-semibold text-emerald-900">
            Documento emitido e baixado
          </h2>
          <p className="mt-1 text-sm text-emerald-800">{doc.title}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => void downloadGeneratedDocument(doc)}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-dark"
            >
              <Download className="h-4 w-4" /> Baixar PDF novamente
            </button>
            <button
              onClick={onAnother}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-dark"
            >
              Gerar outro
            </button>
            <Link
              href="/painel/documentos"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-dark"
            >
              Voltar aos documentos
            </Link>
          </div>
        </div>
      </div>
      {layout && identity && (
        <DocumentPreview
          layout={layout}
          logoUrl={identity.logo?.dataUrl ?? null}
        />
      )}
    </div>
  );
}
