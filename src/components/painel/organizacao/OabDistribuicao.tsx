"use client";

/**
 * A5.1B — destino das comunicações de uma OAB: departamento, responsável
 * padrão (opcional) e uso do principal como fallback. Vale só para o que
 * chegar depois de salvar; nada antigo muda de departamento. O servidor
 * valida tudo de novo.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { DepartmentOption, ResponsibleOption } from "./Responsabilidade";
import HelpHint from "@/components/guia/HelpHint";

export interface OabDistributionValue {
  departmentId: number | null;
  defaultResponsibleId: number | null;
  usePrimaryFallback: boolean;
}

export default function OabDistribuicao({
  oabId,
  label,
  value,
  departments,
  responsibles,
  onSaved,
}: {
  oabId: number;
  label: string;
  value: OabDistributionValue;
  departments: DepartmentOption[];
  responsibles: ResponsibleOption[];
  onSaved: () => void;
}) {
  const [department, setDepartment] = useState(
    value.departmentId ? String(value.departmentId) : "",
  );
  const [responsible, setResponsible] = useState(
    value.defaultResponsibleId ? String(value.defaultResponsibleId) : "",
  );
  const [fallback, setFallback] = useState(value.usePrimaryFallback);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dirty =
    department !== (value.departmentId ? String(value.departmentId) : "") ||
    responsible !==
      (value.defaultResponsibleId ? String(value.defaultResponsibleId) : "") ||
    fallback !== value.usePrimaryFallback;
  const prefix = `oab-${oabId}`;

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/painel/integracoes/oabs/${oabId}/distribuicao`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            departmentId: department ? Number(department) : null,
            defaultResponsibleId: responsible ? Number(responsible) : null,
            usePrimaryFallback: fallback,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error ?? "Não foi possível salvar a distribuição.");
        return;
      }
      setMessage("Distribuição salva. Vale para as próximas comunicações.");
      onSaved();
    } catch {
      setMessage("Erro de rede ao salvar a distribuição.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <fieldset className="basis-full rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
      <legend className="px-1 text-xs font-medium text-gray-600">
        <HelpHint guide="oab.distribuicao">
          Distribuição das comunicações da {label}
        </HelpHint>
      </legend>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={`${prefix}-dep`}
            className="mb-1 block text-xs text-gray-500"
          >
            Departamento de destino
          </label>
          <select
            id={`${prefix}-dep`}
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
          >
            <option value="">Nenhum (usar o principal, se marcado)</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.isPrimary ? `${d.name} (principal)` : d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${prefix}-resp`}
            className="mb-1 block text-xs text-gray-500"
          >
            Responsável padrão (opcional)
          </label>
          <select
            id={`${prefix}-resp`}
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
            className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
          >
            <option value="">Sem responsável padrão</option>
            {responsibles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={fallback}
            onChange={(e) => setFallback(e.target.checked)}
          />
          Sem departamento válido, usar o principal
        </label>
        <Button
          size="sm"
          onClick={() => void save()}
          disabled={!dirty || busy}
          loading={busy}
        >
          Salvar
        </Button>
      </div>
      {message ? (
        <p role="status" className="mt-1 text-xs text-gray-600">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}
