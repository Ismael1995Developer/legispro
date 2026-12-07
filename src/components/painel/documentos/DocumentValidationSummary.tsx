"use client";

/**
 * DocumentValidationSummary — resumo do que o resolvedor encontrou:
 * obrigatórios faltando (bloqueiam a emissão), opcionais em branco (saem
 * como linha para preencher à mão) e quantos vieram do cadastro. Cada
 * pendência leva ao campo correspondente (`#campo-<chave>`).
 */
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { VariableResolution } from "@/lib/documentos/document-variable-resolver";

export default function DocumentValidationSummary({
  resolution,
  serverMissing = [],
}: {
  resolution: VariableResolution;
  /** Pendências devolvidas pelo servidor (422), se houver. */
  serverMissing?: string[];
}) {
  const byKey = new Map(resolution.variables.map((v) => [v.key, v]));
  const required = [
    ...new Set([...resolution.missingRequired, ...serverMissing]),
  ];
  const optional = resolution.missingOptional;
  const fromRecords = resolution.variables.filter(
    (v) => v.status === "auto",
  ).length;
  const edited = resolution.variables.filter(
    (v) => v.status === "manual",
  ).length;

  const link = (key: string) => (
    <li key={key}>
      <a
        href={`#campo-${key}`}
        className="underline decoration-dotted underline-offset-2 hover:decoration-solid"
      >
        {byKey.get(key)?.label ?? key}
      </a>
    </li>
  );

  return (
    <div className="space-y-2" aria-live="polite">
      {required.length > 0 ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {required.length === 1
              ? "Falta 1 dado obrigatório para emitir"
              : `Faltam ${required.length} dados obrigatórios para emitir`}
          </p>
          <ul className="mt-1 ml-6 list-disc space-y-0.5">
            {required.map(link)}
          </ul>
          <p className="mt-1 text-xs">
            Complete abaixo ou no cadastro. Nada é preenchido por suposição.
          </p>
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          Todos os dados obrigatórios estão preenchidos.
        </p>
      )}
      {optional.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <p className="flex items-center gap-2">
            <Info
              className="h-4 w-4 shrink-0 text-gray-500"
              aria-hidden="true"
            />
            Opcionais em branco ({optional.length}) saem como linha para
            preencher à mão:
          </p>
          <ul className="mt-1 ml-6 list-disc space-y-0.5">
            {optional.map(link)}
          </ul>
        </div>
      )}
      <p className="text-xs text-gray-600">
        {fromRecords} campo(s) vieram do cadastro
        {edited > 0 ? ` · ${edited} revisado(s) por você neste documento` : ""}.
      </p>
    </div>
  );
}
