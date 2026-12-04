"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Plus,
  Pencil,
  Power,
  ShieldCheck,
  Lock,
  X,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import PermissionMatrix, {
  type GrantMap,
  grantMapToRoleGrants,
  roleGrantsToMap,
} from "@/components/painel/usuarios/PermissionMatrix";
import type { RoleDTO, RoleSummaryDTO } from "@/lib/roles/types";

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

export default function RoleManager() {
  const [roles, setRoles] = useState<RoleSummaryDTO[] | null>(null);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/cargos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRoles(d?.roles ?? []))
      .catch(() => setRoles([]));
  }, []);

  useEffect(() => load(), [load]);

  const toggleActive = useCallback(
    async (r: RoleSummaryDTO) => {
      const label = r.isActive ? "desativar" : "reativar";
      if (!confirm(`Confirma ${label} o cargo "${r.name}"?`)) return;
      setTogglingId(r.id);
      try {
        // Busca o cargo completo (permissões + descrição) antes de salvar —
        // `updateRoleSchema` substitui TODAS as permissões pelo que for
        // enviado; mandar só {isActive} apagaria as permissões do cargo
        // (permissions cai no default `[]` do schema).
        const detailRes = await fetch(`/api/painel/cargos/${r.id}`);
        if (!detailRes.ok) throw new Error();
        const { role }: { role: RoleDTO } = await detailRes.json();
        const res = await fetch(`/api/painel/cargos/${r.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: role.name,
            description: role.description || undefined,
            isActive: !role.isActive,
            permissions: role.permissions,
          }),
        });
        if (res.ok) {
          load();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || `Não foi possível ${label} o cargo.`);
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

  const remove = useCallback(
    async (r: RoleSummaryDTO) => {
      if (
        !confirm(
          `Excluir DEFINITIVAMENTE o cargo "${r.name}"?\n\nEsta ação não pode ser desfeita. Se quiser apenas tirá-lo de uso, use Desativar.`,
        )
      )
        return;
      setDeletingId(r.id);
      try {
        const res = await fetch(`/api/painel/cargos/${r.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          load();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || "Não foi possível excluir o cargo.");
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

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Cargos são templates de permissão. Editar um cargo não altera
          personalizações individuais já salvas em cada usuário.
        </p>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setEditingId("new")}
        >
          Novo cargo
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Cargo</th>
              <th className="px-4 py-3 text-center font-medium">Usuários</th>
              <th className="px-4 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {roles === null ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-gray-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : (
              roles.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
                        <ShieldCheck className="h-4 w-4" />
                      </span>
                      <p className="font-medium text-gray-900">{r.name}</p>
                      {r.isSystem && (
                        <span
                          title="Cargo padrão do sistema — não pode ser excluído"
                          className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500"
                        >
                          <Lock className="h-3 w-3" /> sistema
                        </span>
                      )}
                      {!r.isActive && (
                        <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] text-gray-600">
                          inativo
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">
                    {r.userCount}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingId(r.id)}
                        title="Editar"
                        aria-label={`Editar o cargo ${r.name}`}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(r)}
                        disabled={togglingId === r.id}
                        title={r.isActive ? "Desativar" : "Reativar"}
                        aria-label={`${r.isActive ? "Desativar" : "Reativar"} o cargo ${r.name}`}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {togglingId === r.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                      </button>
                      {!r.isSystem && (
                        <button
                          onClick={() => remove(r)}
                          disabled={deletingId === r.id}
                          title="Excluir definitivamente"
                          aria-label={`Excluir definitivamente o cargo ${r.name}`}
                          className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingId === r.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingId !== null && (
        <RoleDrawer
          roleId={editingId === "new" ? null : editingId}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            setEditingId(null);
            load();
          }}
          onDeleted={() => {
            setEditingId(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function RoleDrawer({
  roleId,
  onClose,
  onSaved,
  onDeleted,
}: {
  roleId: number | null;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [role, setRole] = useState<RoleDTO | null>(null);
  const [loading, setLoading] = useState(roleId !== null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [grants, setGrants] = useState<GrantMap>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (roleId === null) return;
    setLoading(true);
    fetch(`/api/painel/cargos/${roleId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { role: RoleDTO } | null) => {
        if (!d) return;
        setRole(d.role);
        setName(d.role.name);
        setDescription(d.role.description ?? "");
        setIsActive(d.role.isActive);
        setGrants(roleGrantsToMap(d.role.permissions));
      })
      .finally(() => setLoading(false));
  }, [roleId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(
        roleId ? `/api/painel/cargos/${roleId}` : "/api/painel/cargos",
        {
          method: roleId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description: description || undefined,
            isActive,
            permissions: grantMapToRoleGrants(grants),
          }),
        },
      );
      if (res.ok) {
        onSaved();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Não foi possível salvar o cargo.");
      }
    } catch {
      // Falha de rede/timeout — sem isso, o request nunca chega a `res.ok`
      // e a tela ficava travada em "salvando" sem nenhum aviso (parecia que
      // o clique simplesmente não fez nada).
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!role) return;
    if (
      !confirm(
        `Excluir o cargo "${role.name}"? Esta ação não pode ser desfeita.`,
      )
    )
      return;
    setDeleting(true);
    const res = await fetch(`/api/painel/cargos/${role.id}`, {
      method: "DELETE",
    });
    setDeleting(false);
    if (res.ok) {
      onDeleted();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Não foi possível excluir o cargo.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">
            {roleId ? "Editar cargo" : "Novo cargo"}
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

        {loading ? (
          <div className="flex flex-1 items-center justify-center text-gray-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Nome
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    disabled={role?.isSystem}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Descrição{" "}
                    <span className="font-normal text-gray-400">
                      (opcional)
                    </span>
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              {role && role.userCount > 0 && (
                <p className="text-xs text-gray-400">
                  {role.userCount} usuário(s) com este cargo — alterações na
                  matriz abaixo valem para todos que não tenham personalização
                  individual.
                </p>
              )}

              {role && (
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded"
                  />
                  Cargo ativo
                </label>
              )}

              <div>
                <h3 className="mb-2 text-sm font-semibold text-gray-900">
                  Permissões
                </h3>
                <PermissionMatrix grants={grants} onChange={setGrants} />
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-gray-100 px-6 py-4">
              {role && !role.isSystem && role.userCount === 0 && (
                <Button
                  type="button"
                  variant="danger"
                  leftIcon={<Trash2 className="h-4 w-4" />}
                  loading={deleting}
                  onClick={handleDelete}
                >
                  Excluir
                </Button>
              )}
              <div className="ml-auto flex gap-3">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" loading={saving}>
                  Salvar
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
