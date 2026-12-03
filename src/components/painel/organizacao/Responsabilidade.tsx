"use client";

/**
 * A5.1A — peças compartilhadas pelas listas de clientes e processos:
 * opções (departamentos e responsáveis elegíveis), filtros e a barra de
 * transferência em lote. O servidor confere tudo de novo (escopo de cada
 * registro, destino do escritório, responsável elegível); a tela só oferece.
 */

import { useCallback, useEffect, useState } from "react";
import { FilterSelect } from "@/components/ui/Select";
import { Button } from "@/components/ui/button";
import HelpHint from "@/components/guia/HelpHint";

export type ResponsibilityResource = "clients" | "processes";

export interface DepartmentOption {
  id: number;
  name: string;
  isPrimary: boolean;
}
export interface ResponsibleOption {
  id: number;
  name: string;
}

export function useResponsibilityOptions(resource: ResponsibilityResource) {
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [responsibles, setResponsibles] = useState<ResponsibleOption[]>([]);
  useEffect(() => {
    let active = true;
    fetch(`/api/painel/organizacao/opcoes?recurso=${resource}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setDepartments(d.departments);
        setResponsibles(d.responsibles);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [resource]);
  return { departments, responsibles };
}

const departmentLabel = (d: DepartmentOption) =>
  d.isPrimary ? `${d.name} (principal)` : d.name;

/** Filtros de departamento e responsável (valores em string; "" = todos). */
export function ResponsibilityFilters({
  departments,
  responsibles,
  departmentId,
  responsibleId,
  onDepartment,
  onResponsible,
}: {
  departments: DepartmentOption[];
  responsibles: ResponsibleOption[];
  departmentId: string;
  responsibleId: string;
  onDepartment: (value: string) => void;
  onResponsible: (value: string) => void;
}) {
  return (
    <>
      <div className="flex min-w-0 w-full items-center gap-1 sm:w-auto">
        <div className="min-w-0 flex-1 sm:w-48 sm:flex-none [&>div]:w-full">
          <FilterSelect
            aria-label="Departamento responsável"
            placeholder="Todos os departamentos"
            value={departmentId}
            onChange={(e) => onDepartment(e.target.value)}
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {departmentLabel(d)}
              </option>
            ))}
          </FilterSelect>
        </div>
        <HelpHint guide="responsabilidade.a-confirmar" />
      </div>
      <div className="min-w-0 w-full sm:w-48 [&>div]:w-full">
        <FilterSelect
          aria-label="Usuário responsável"
          placeholder="Todos os responsáveis"
          value={responsibleId}
          onChange={(e) => onResponsible(e.target.value)}
        >
          {responsibles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </FilterSelect>
      </div>
    </>
  );
}

const SEM_RESPONSAVEL = "nenhum";

/**
 * Barra de transferência dos itens selecionados. Mostra-se só com seleção.
 * Chama `onDone` depois de uma transferência para a lista recarregar.
 */
export function TransferBar({
  resource,
  selectedIds,
  departments,
  responsibles,
  onClear,
  onDone,
}: {
  resource: ResponsibilityResource;
  selectedIds: number[];
  departments: DepartmentOption[];
  responsibles: ResponsibleOption[];
  onClear: () => void;
  onDone: () => void;
}) {
  const [department, setDepartment] = useState("");
  const [responsible, setResponsible] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const submit = useCallback(async () => {
    if (!department && !responsible) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/painel/${resource === "clients" ? "clientes" : "processos"}/transferir`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids: selectedIds,
            ...(department ? { departamentoId: Number(department) } : {}),
            ...(responsible
              ? {
                  responsavelId:
                    responsible === SEM_RESPONSAVEL
                      ? null
                      : Number(responsible),
                }
              : {}),
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          kind: "error",
          text: data.error ?? "Não foi possível transferir.",
        });
        return;
      }
      setMessage({
        kind: "ok",
        text: `${data.changed ?? 0} registro(s) transferido(s).`,
      });
      setDepartment("");
      setResponsible("");
      onDone();
    } catch {
      setMessage({ kind: "error", text: "Erro de rede ao transferir." });
    } finally {
      setBusy(false);
    }
  }, [department, responsible, resource, selectedIds, onDone]);

  if (selectedIds.length === 0 && !message) return null;

  return (
    <div
      role="region"
      aria-label="Transferir selecionados"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-legis-navy/20 bg-legis-navy/5 p-3 text-sm"
    >
      {selectedIds.length > 0 ? (
        <>
          <span className="font-medium text-legis-ink">
            {selectedIds.length} selecionado(s)
          </span>
          <div className="min-w-0 w-full sm:w-48 [&>div]:w-full">
            <FilterSelect
              aria-label="Transferir para o departamento"
              placeholder="Departamento (manter)"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {departmentLabel(d)}
                </option>
              ))}
            </FilterSelect>
          </div>
          <div className="min-w-0 w-full sm:w-48 [&>div]:w-full">
            <FilterSelect
              aria-label="Transferir para o responsável"
              placeholder="Responsável (manter)"
              value={responsible}
              onChange={(e) => setResponsible(e.target.value)}
            >
              <option value={SEM_RESPONSAVEL}>Sem responsável</option>
              {responsibles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </FilterSelect>
          </div>
          <Button
            onClick={submit}
            loading={busy}
            disabled={busy || (!department && !responsible)}
          >
            Transferir
          </Button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg px-2 py-1.5 text-sm text-legis-muted underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
          >
            Limpar seleção
          </button>
        </>
      ) : null}
      {message ? (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={
            message.kind === "error" ? "text-red-700" : "text-legis-ink"
          }
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
