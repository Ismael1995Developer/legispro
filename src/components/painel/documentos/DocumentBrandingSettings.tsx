"use client";

/**
 * DocumentBrandingSettings — controles da identidade visual do documento:
 * logotipo (usar, tamanho, alinhamento), cabeçalho, rodapé, marca-d'água e
 * margens. Controlado (`value` + `onChange`) e sem efeito colateral:
 *
 * - Configurações → padrão do escritório (grava no servidor);
 * - Gerador → personalização SÓ deste documento (o padrão não muda).
 */
import {
  LOGO_ALIGNS,
  LOGO_ALIGN_LABELS,
  LOGO_SIZES,
  LOGO_SIZE_LABELS,
  MARGIN_MAX_MM,
  MARGIN_MIN_MM,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  type DocumentBranding,
  type DocumentMargins,
} from "@/lib/documentos/branding";
import { useEffect, useState } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";

export default function DocumentBrandingSettings({
  value,
  onChange,
  hasLogo,
  idPrefix = "branding",
}: {
  value: DocumentBranding;
  onChange: (next: DocumentBranding) => void;
  /** Há logotipo configurado no escritório? */
  hasLogo: boolean;
  idPrefix?: string;
}) {
  const set = (patch: Partial<DocumentBranding>) =>
    onChange({ ...value, ...patch });
  const id = (s: string) => `${idPrefix}-${s}`;

  const margin = (key: keyof DocumentMargins, label: string) => (
    <MarginInput
      id={id(`margem-${key}`)}
      label={label}
      value={value.margins[key]}
      onCommit={(n) => set({ margins: { ...value.margins, [key]: n } })}
    />
  );

  const check = (
    key: string,
    label: string,
    checked: boolean,
    onToggle: (v: boolean) => void,
    disabled = false,
  ) => (
    <label
      htmlFor={id(key)}
      className={`flex items-start gap-2 text-sm ${disabled ? "text-gray-400" : "text-gray-700"}`}
    >
      <input
        id={id(key)}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onToggle(e.target.checked)}
        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
      />
      <span>{label}</span>
    </label>
  );

  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-gray-800">Logotipo</legend>
        {!hasLogo && (
          <p className="text-xs text-gray-600">
            Nenhum logotipo configurado: o documento sai limpo, sem imagem.
          </p>
        )}
        {check(
          "usar-logo",
          "Mostrar o logotipo no cabeçalho",
          value.showLogo,
          (v) => set({ showLogo: v }),
          !hasLogo,
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-gray-600">Alinhamento</span>
          <SegmentedControl
            ariaLabel="Alinhamento do cabeçalho"
            value={value.logoAlign}
            onChange={(v) => set({ logoAlign: v })}
            options={LOGO_ALIGNS.map((a) => ({
              value: a,
              label: LOGO_ALIGN_LABELS[a],
            }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-gray-600">Tamanho</span>
          <SegmentedControl
            ariaLabel="Tamanho do logotipo"
            value={value.logoSize}
            onChange={(v) => set({ logoSize: v })}
            options={LOGO_SIZES.map((s) => ({
              value: s,
              label: LOGO_SIZE_LABELS[s],
            }))}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">Cabeçalho</legend>
        {check(
          "cab-nome",
          "Nome do escritório",
          value.header.showOfficeName,
          (v) => set({ header: { ...value.header, showOfficeName: v } }),
        )}
        {check(
          "cab-detalhes",
          "Advogado(a), OAB e CNPJ",
          value.header.showDetails,
          (v) => set({ header: { ...value.header, showDetails: v } }),
        )}
        {check(
          "cab-todas",
          "Repetir em todas as páginas (desmarcado: só na primeira)",
          value.header.allPages,
          (v) => set({ header: { ...value.header, allPages: v } }),
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">Rodapé</legend>
        {check(
          "rod-contato",
          "Endereço, telefone e e-mail do escritório",
          value.footer.showContact,
          (v) => set({ footer: { ...value.footer, showContact: v } }),
        )}
        {check(
          "rod-paginas",
          "Numeração “Página n de N” (com mais de uma página)",
          value.footer.showPageNumbers,
          (v) => set({ footer: { ...value.footer, showPageNumbers: v } }),
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">
          Marca-d&apos;água
        </legend>
        {check(
          "marca",
          "Logotipo do escritório bem claro, ao fundo de cada página",
          value.watermark.enabled,
          (v) => set({ watermark: { ...value.watermark, enabled: v } }),
          !hasLogo,
        )}
        {value.watermark.enabled && hasLogo && (
          <label
            htmlFor={id("opacidade")}
            className="block text-xs text-gray-600"
          >
            Intensidade: {Math.round(value.watermark.opacity * 100)}%
            <input
              id={id("opacidade")}
              type="range"
              min={WATERMARK_OPACITY_MIN}
              max={WATERMARK_OPACITY_MAX}
              step={0.01}
              value={value.watermark.opacity}
              onChange={(e) =>
                set({
                  watermark: {
                    ...value.watermark,
                    opacity: Number(e.target.value),
                  },
                })
              }
              className="mt-1 block w-full accent-primary"
            />
          </label>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-gray-800">Margens</legend>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {margin("top", "Superior")}
          {margin("bottom", "Inferior")}
          {margin("left", "Esquerda")}
          {margin("right", "Direita")}
        </div>
      </fieldset>
    </div>
  );
}

/** Campo de margem: digita livre, confere a faixa ao sair do campo. */
function MarginInput({
  id,
  label,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  onCommit: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(",", "."));
    const next = Number.isFinite(n)
      ? Math.min(MARGIN_MAX_MM, Math.max(MARGIN_MIN_MM, Math.round(n)))
      : value;
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <label className="block" htmlFor={id}>
      <span className="block text-xs text-gray-600">{label} (mm)</span>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={MARGIN_MIN_MM}
        max={MARGIN_MAX_MM}
        step={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
        aria-describedby={`${id}-faixa`}
        className="mt-1 w-full rounded-md border border-gray-200 px-2.5 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
      <span id={`${id}-faixa`} className="sr-only">
        De {MARGIN_MIN_MM} a {MARGIN_MAX_MM} milímetros
      </span>
    </label>
  );
}
