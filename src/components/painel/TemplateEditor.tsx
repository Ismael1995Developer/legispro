"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, ArrowLeft, Plus } from "lucide-react";
import {
  DOCUMENT_VARIABLES,
  VARIABLE_CATEGORY_ORDER,
  VARIABLE_CATEGORY_LABELS,
} from "@/lib/documentos/variables";
import { replaceVariables } from "@/lib/documentos/render";
import { DOCUMENT_TYPE_LABELS, AREA_LABELS } from "@/lib/documentos/labels";
import { DOCUMENT_TYPES, DOCUMENT_AREAS } from "@/lib/documentos/types";
import { useSystemOptions } from "@/hooks/useSystemOptions";

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

/** Valores de exemplo p/ o preview (a partir do catálogo de variáveis). */
const EXAMPLE_VALUES: Record<string, string> = Object.fromEntries(
  DOCUMENT_VARIABLES.map((v) => [v.key, v.example]),
);

export default function TemplateEditor({
  templateId,
}: {
  templateId?: number;
}) {
  const router = useRouter();
  const isEdit = templateId != null;

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<string>("contrato");
  const [area, setArea] = useState("");

  const typeOptions = useSystemOptions(
    "document_type",
    DOCUMENT_TYPES.map((t) => ({ value: t, label: DOCUMENT_TYPE_LABELS[t] })),
  );
  const areaOptions = useSystemOptions(
    "area",
    DOCUMENT_AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] ?? a })),
  );
  const [category, setCategory] = useState("");
  const [content, setContent] = useState("");
  const [isActive, setIsActive] = useState(true);

  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/painel/documentos/modelos/${templateId}`);
        if (res.ok && active) {
          const { template } = await res.json();
          setName(template.name);
          setType(template.type);
          setArea(template.area ?? "");
          setCategory(template.category ?? "");
          setContent(template.content);
          setIsActive(template.isActive);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [templateId, isEdit]);

  const preview = useMemo(
    () => replaceVariables(content, EXAMPLE_VALUES),
    [content],
  );

  function insertVariable(key: string) {
    const token = `{{${key}}}`;
    const el = contentRef.current;
    if (!el) {
      setContent((c) => c + token);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + token + content.slice(end);
    setContent(next);
    // reposiciona o cursor após o token
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleSubmit() {
    if (name.trim().length < 2) {
      setError("Informe o nome do modelo.");
      return;
    }
    if (content.trim().length < 10) {
      setError("O conteúdo está muito curto.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const payload = {
      name: name.trim(),
      type,
      area: area || undefined,
      category: category || undefined,
      content,
      isActive,
    };

    try {
      const res = await fetch(
        isEdit
          ? `/api/painel/documentos/modelos/${templateId}`
          : "/api/painel/documentos/modelos",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Falha ao salvar o modelo.");
        return;
      }
      router.push("/painel/documentos");
      router.refresh();
    } catch {
      setError("Erro de rede ao salvar.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <Link
        href="/painel/documentos"
        className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Documentos
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Editor */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nome do modelo
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Contrato de honorários"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tipo
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={inputClass}
              >
                {typeOptions.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Área (opcional)
              </label>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className={inputClass}
              >
                <option value="">—</option>
                {areaOptions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Conteúdo
            </label>
            <textarea
              ref={contentRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={18}
              placeholder="Escreva o texto do documento. Use variáveis como {{nome_cliente}}."
              className={`${inputClass} font-mono text-sm leading-relaxed`}
            />
            <p className="text-xs text-gray-400 mt-1">
              Variáveis no formato{" "}
              <code className="bg-gray-100 px-1 rounded">{"{{chave}}"}</code>{" "}
              são substituídas na geração.
            </p>
          </div>

          {isEdit && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-gray-300"
              />
              Modelo ativo (aparece no gerador)
            </label>
          )}

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-60 transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEdit ? "Salvar alterações" : "Criar modelo"}
          </button>
        </div>

        {/* Painel de variáveis + preview */}
        <div className="space-y-5">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-sm font-medium text-gray-700 mb-2">
              Variáveis disponíveis
            </p>
            <div className="space-y-3 max-h-72 overflow-auto pr-1">
              {VARIABLE_CATEGORY_ORDER.map((cat) => (
                <div key={cat}>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                    {VARIABLE_CATEGORY_LABELS[cat]}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DOCUMENT_VARIABLES.filter((v) => v.category === cat).map(
                      (v) => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => insertVariable(v.key)}
                          title={v.description}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-primary text-sm font-medium text-white hover:bg-primary-dark transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" /> {v.label}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-1">
              Pré-visualização (valores de exemplo)
            </p>
            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm max-h-80 overflow-auto">
              {content.trim() ? (
                <pre className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-gray-800">
                  {preview}
                </pre>
              ) : (
                <p className="text-sm text-gray-400">
                  O conteúdo aparecerá aqui.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
