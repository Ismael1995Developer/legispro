"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { TagRefDTO } from "@/lib/tags/types";

function readableTextColor(hex: string): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return "#111827";
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  // Luminância relativa (WCAG) — decide branco ou preto para contraste adequado.
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#111827" : "#ffffff";
}

export function TagBadge({ tag }: { tag: TagRefDTO }) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
      style={{
        backgroundColor: tag.color,
        color: readableTextColor(tag.color),
      }}
    >
      {tag.name}
    </span>
  );
}

/** Seleção múltipla de tags (processo). Tags arquivadas continuam aparecendo
 * se já estiverem selecionadas (preserva o vínculo histórico), mas somem da
 * lista de opções para novos vínculos. */
export default function TagPicker({
  value,
  onChange,
}: {
  value: TagRefDTO[];
  onChange: (tags: TagRefDTO[]) => void;
}) {
  const [options, setOptions] = useState<TagRefDTO[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/painel/tags")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setOptions(d?.tags ?? []))
      .catch(() => setOptions([]));
  }, []);

  const selectedIds = new Set(value.map((t) => t.id));
  const available = options.filter((t) => !selectedIds.has(t.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {value.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: tag.color,
              color: readableTextColor(tag.color),
            }}
          >
            {tag.name}
            <button
              type="button"
              onClick={() => onChange(value.filter((t) => t.id !== tag.id))}
              aria-label={`Remover tag ${tag.name}`}
              className="rounded-full hover:opacity-75"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-500 hover:border-brand-primary hover:text-brand-primary"
        >
          + tag
        </button>
      </div>
      {open && (
        <div className="flex flex-wrap gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2">
          {available.length === 0 ? (
            <span className="text-xs text-gray-400">
              Nenhuma tag disponível. Crie em Configurações.
            </span>
          ) : (
            available.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => {
                  onChange([...value, tag]);
                  setOpen(false);
                }}
                className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium hover:opacity-80"
                style={{
                  backgroundColor: tag.color,
                  color: readableTextColor(tag.color),
                }}
              >
                {tag.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
