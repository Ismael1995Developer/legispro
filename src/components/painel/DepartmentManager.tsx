"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Plus,
  Pencil,
  Building2,
  Power,
  Trash2,
  X,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import type { DepartmentDTO } from "@/lib/departments/types";
import HelpHint from "@/components/guia/HelpHint";

interface BasicUser {
  id: number;
  name: string;
  email: string;
}

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

export default function DepartmentManager() {
  const [departments, setDepartments] = useState<DepartmentDTO[] | null>(null);
  const [users, setUsers] = useState<BasicUser[]>([]);
  const [editing, setEditing] = useState<DepartmentDTO | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // A5.1A: principal e realocação de vínculos na exclusão.
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [reallocating, setReallocating] = useState<DepartmentDTO | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/departamentos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDepartments(d?.departments ?? []))
      .catch(() => setDepartments([]));
  }, []);

  const toggleActive = useCallback(
    async (d: DepartmentDTO) => {
      const label = d.isActive ? "desativar" : "reativar";
      if (!confirm(`Confirma ${label} o departamento "${d.name}"?`)) return;
      setTogglingId(d.id);
      try {
        const res = await fetch(`/api/painel/departamentos/${d.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: d.name,
            code: d.code,
            description: d.description || undefined,
            managerId: d.managerId ?? undefined,
            isActive: !d.isActive,
          }),
        });
        if (res.ok) {
          load();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || `Não foi possível ${label} o departamento.`);
        }
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setTogglingId(null);
      }
    },
    [load],
  );

  const makePrimary = useCallback(
    async (d: DepartmentDTO) => {
      if (
        !confirm(
          `Tornar "${d.name}" o departamento principal?\n\nNovos cadastros sem departamento do usuário passam a ir para ele. Nenhum cliente ou processo existente muda.`,
        )
      )
        return;
      setPrimaryId(d.id);
      try {
        const res = await fetch(`/api/painel/departamentos/${d.id}/principal`, {
          method: "POST",
        });
        if (res.ok) {
          load();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || "Não foi possível tornar este o principal.");
        }
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setPrimaryId(null);
      }
    },
    [load],
  );

  const remove = useCallback(
    async (d: DepartmentDTO, reallocateTo?: number) => {
      // Com clientes ou processos vinculados, primeiro escolhe o destino.
      if (reallocateTo === undefined && d.clientCount + d.processCount > 0) {
        setReallocating(d);
        return;
      }
      if (
        !confirm(
          `Excluir DEFINITIVAMENTE o departamento "${d.name}"?\n\nEsta ação não pode ser desfeita. Se quiser apenas tirá-lo de uso preservando o histórico, use Desativar.`,
        )
      )
        return;
      setDeletingId(d.id);
      try {
        const query = reallocateTo ? `?realocarPara=${reallocateTo}` : "";
        const res = await fetch(`/api/painel/departamentos/${d.id}${query}`, {
          method: "DELETE",
        });
        if (res.ok) {
          setReallocating(null);
          load();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || "Não foi possível excluir o departamento.");
        }
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setDeletingId(null);
      }
    },
    [load],
  );

  useEffect(() => {
    load();
    fetch("/api/painel/usuarios/basico")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, [load]);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2">
          <p className="text-sm text-gray-500">
            Organizam usuários e definem o escopo &ldquo;do meu
            departamento&rdquo; das permissões. Clientes e processos têm um
            departamento responsável. O principal recebe os cadastros sem
            departamento definido e não pode ser excluído nem desativado.
          </p>
          <HelpHint guide="departamentos.gestores" />
        </div>
        <Button
          className="shrink-0 self-start whitespace-nowrap"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setEditing("new")}
        >
          Novo departamento
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Código</th>
              <th className="px-4 py-3 font-medium">Gestor</th>
              <th className="px-4 py-3 text-center font-medium">Usuários</th>
              <th className="hidden px-4 py-3 text-center font-medium md:table-cell">
                Clientes / processos
              </th>
              <th className="px-4 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {departments === null ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : departments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  Nenhum departamento cadastrado.
                </td>
              </tr>
            ) : (
              departments.map((d) => (
                <tr key={d.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
                        <Building2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-medium text-gray-900">{d.name}</p>
                        {d.description && (
                          <p className="text-xs text-gray-400">
                            {d.description}
                          </p>
                        )}
                      </div>
                      {d.isPrimary && (
                        <span className="rounded-full bg-secondary/20 px-1.5 py-0.5 text-xs font-semibold text-legis-ink">
                          principal
                        </span>
                      )}
                      {!d.isActive && (
                        <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-xs text-gray-600">
                          inativo
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">
                      {d.code}
                    </code>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {d.managerName ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">
                    {d.userCount}
                  </td>
                  <td className="hidden px-4 py-3 text-center text-gray-600 md:table-cell">
                    {d.clientCount} / {d.processCount}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditing(d)}
                        title="Editar"
                        aria-label={`Editar o departamento ${d.name}`}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {!d.isPrimary && d.isActive ? (
                        <button
                          onClick={() => makePrimary(d)}
                          disabled={primaryId === d.id}
                          title="Tornar principal"
                          aria-label={`Tornar ${d.name} o departamento principal`}
                          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-secondary disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {primaryId === d.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Star className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                      <button
                        onClick={() => toggleActive(d)}
                        disabled={togglingId === d.id || d.isPrimary}
                        title={d.isActive ? "Desativar" : "Reativar"}
                        aria-label={`${d.isActive ? "Desativar" : "Reativar"} o departamento ${d.name}`}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {togglingId === d.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={() => remove(d)}
                        disabled={deletingId === d.id || d.isPrimary}
                        title="Excluir definitivamente"
                        aria-label={`Excluir definitivamente o departamento ${d.name}`}
                        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === d.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {reallocating && departments ? (
        <ReallocateModal
          department={reallocating}
          options={departments.filter(
            (o) => o.isActive && o.id !== reallocating.id,
          )}
          busy={deletingId === reallocating.id}
          onCancel={() => setReallocating(null)}
          onConfirm={(target) => remove(reallocating, target)}
        />
      ) : null}

      {editing && (
        <DepartmentModal
          department={editing === "new" ? null : editing}
          users={users}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function DepartmentModal({
  department,
  users,
  onClose,
  onSaved,
}: {
  department: DepartmentDTO | null;
  users: BasicUser[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(department?.name ?? "");
  const [code, setCode] = useState(department?.code ?? "");
  const [description, setDescription] = useState(department?.description ?? "");
  const [managerId, setManagerId] = useState(
    department?.managerId?.toString() ?? "",
  );
  const [isActive, setIsActive] = useState(department?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(
        department
          ? `/api/painel/departamentos/${department.id}`
          : "/api/painel/departamentos",
        {
          method: department ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            code: code.toUpperCase(),
            description: description || undefined,
            managerId: managerId ? Number(managerId) : undefined,
            isActive,
          }),
        },
      );
      if (res.ok) {
        onSaved();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Não foi possível salvar o departamento.");
      }
    } catch {
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">
            {department ? "Editar departamento" : "Novo departamento"}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Nome
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Código{" "}
              <span className="font-normal text-gray-400">
                (letras maiúsculas, números, _)
              </span>
            </label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              required
              maxLength={30}
              placeholder="FINANCEIRO"
              className={`${inputCls} font-mono uppercase`}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Descrição{" "}
              <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Gestor{" "}
              <span className="font-normal text-gray-400">
                (opcional, organizacional)
              </span>
            </label>
            <Select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              placeholder="Nenhum"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
          {department && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded"
              />
              Departamento ativo
            </label>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={saving} fullWidth>
              Salvar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** A5.1A: destino dos clientes e processos de um departamento excluído. */
function ReallocateModal({
  department,
  options,
  busy,
  onCancel,
  onConfirm,
}: {
  department: DepartmentDTO;
  options: DepartmentDTO[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (targetId: number) => void;
}) {
  const [target, setTarget] = useState("");
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="realocar-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl">
        <h2
          id="realocar-titulo"
          className="text-lg font-semibold text-gray-900"
        >
          Para onde vão os vínculos?
        </h2>
        <p className="text-sm text-gray-600">
          &ldquo;{department.name}&rdquo; é responsável por{" "}
          {department.clientCount} cliente(s) e {department.processCount}{" "}
          processo(s). Escolha o departamento que passa a responder por eles. A
          mudança fica na auditoria. Só quem pode editar todos os clientes e
          processos consegue concluir.
        </p>
        <Select
          aria-label="Departamento de destino"
          placeholder="Selecione"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.isPrimary ? `${o.name} (principal)` : o.name}
            </option>
          ))}
        </Select>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          <Button
            onClick={() => target && onConfirm(Number(target))}
            disabled={!target || busy}
            loading={busy}
          >
            Realocar e excluir
          </Button>
        </div>
      </div>
    </div>
  );
}
