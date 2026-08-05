"use client";

import { useState } from "react";
import { Type, RotateCcw, ChevronDown, ChevronUp } from "lucide-react";
import {
  ALIGN_OPTIONS,
  DEFAULT_FORMAT,
  FONT_OPTIONS,
  type DocumentFormatOptions,
} from "@/lib/documentos/format-options";
import { Select } from "@/components/ui/Select";

/**
 * Bloco de controles de formatação do documento PDF.
 * Reusável: aceita `value` + `onChange` e é independente do gerador.
 *
 * Persistência fica por conta do componente pai (loadFormatOptions/saveFormatOptions).
 */
export default function DocumentFormatControls({
  value,
  onChange,
  defaultOpen = false,
}: {
  value: DocumentFormatOptions;
  onChange: (next: DocumentFormatOptions) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const set = <K extends keyof DocumentFormatOptions>(
    key: K,
    v: DocumentFormatOptions[K],
  ) => onChange({ ...value, [key]: v });

  const reset = () => onChange(DEFAULT_FORMAT);

  return (
    <div className="border border-gray-200 rounded-xl bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm font-medium text-gray-700">
          <Type className="w-4 h-4 text-primary" />
          Formatação do documento
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-gray-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-400" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-gray-100 space-y-4">
          {/* Fonte e alinhamento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
            <Field label="Fonte">
              <Select
                value={value.fontFamily}
                onChange={(e) =>
                  set(
                    "fontFamily",
                    e.target.value as DocumentFormatOptions["fontFamily"],
                  )
                }
                compact
                placeholder=""
              >
                {FONT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Alinhamento">
              <Select
                value={value.textAlign}
                onChange={(e) =>
                  set(
                    "textAlign",
                    e.target.value as DocumentFormatOptions["textAlign"],
                  )
                }
                compact
                placeholder=""
              >
                {ALIGN_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {/* Tamanhos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <NumberField
              label="Corpo (pt)"
              min={8}
              max={18}
              step={0.5}
              value={value.bodyFontSize}
              onChange={(v) => set("bodyFontSize", v)}
            />
            <NumberField
              label="Título (pt)"
              min={10}
              max={28}
              step={0.5}
              value={value.titleFontSize}
              onChange={(v) => set("titleFontSize", v)}
            />
            <NumberField
              label="Entre linhas"
              min={1}
              max={2.5}
              step={0.05}
              value={value.lineHeight}
              onChange={(v) => set("lineHeight", v)}
            />
            <NumberField
              label="Entre parágrafos"
              min={0}
              max={3}
              step={0.25}
              value={value.paragraphSpacing}
              onChange={(v) => set("paragraphSpacing", v)}
            />
          </div>

          {/* Margens e indentação */}
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Margem lateral (pt)"
              min={24}
              max={120}
              step={2}
              value={value.sideMargin}
              onChange={(v) => set("sideMargin", v)}
            />
            <NumberField
              label="Recuo 1ª linha (pt)"
              min={0}
              max={60}
              step={2}
              value={value.firstLineIndent}
              onChange={(v) => set("firstLineIndent", v)}
            />
          </div>

          {/* Booleano */}
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={value.boldTitle}
              onChange={(e) => set("boldTitle", e.target.checked)}
              className="rounded border-gray-300 text-primary focus:ring-primary"
            />
            Título em negrito
          </label>

          <div className="flex justify-end pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const selectClass =
  "w-full px-2.5 py-1.5 rounded-md border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-xs text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className={selectClass}
      />
    </Field>
  );
}
