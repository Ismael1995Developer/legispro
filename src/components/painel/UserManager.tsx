"use client";

import LimitReachedNotice from "@/components/plano/LimitReachedNotice";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Loader2,
  Plus,
  Pencil,
  Power,
  Trash2,
  X,
  ShieldCheck,
  KeyRound,
  ShieldOff,
  ArrowRightLeft,
  Copy,
  Check,
  AlertTriangle,
  Search,
  UserRound,
  Ban,
  Bot,
} from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import PermissionMatrix, {
  roleGrantsToMap,
  summarizeGrants,
} from "@/components/painel/usuarios/PermissionMatrix";
import UserTabs from "@/components/painel/usuarios/UserTabs";
import {
  AGENT_USER_TABS,
  EMPTY_USER_FORM,
  VISIBLE_USER_TABS,
  buildAgentPayload,
  buildUserPayload,
  dirtyTabs,
  formFromDetail,
  initialsOf,
  isFormDirty,
  validateUserForm,
  withKind,
  type UserFormError,
  type UserFormState,
  type UserTabId,
} from "@/components/painel/usuarios/user-form";
import {
  AGENT_RESOURCE_CATALOG,
  AGENT_SCOPES,
  isAgentKind,
} from "@/lib/permissions/agent-policy";
import {
  DELETABLE_STATUSES,
  type AgentCapabilityDTO,
  type PendingItemsSummary,
  type UserDetailDTO,
  type UserListItemDTO,
} from "@/lib/users/types";
import type { RoleDTO, RoleSummaryDTO } from "@/lib/roles/types";
import type { DepartmentDTO } from "@/lib/departments/types";

const inputCls =
  "w-full disabled:bg-gray-100 disabled:text-gray-700 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

interface BasicUser {
  id: number;
  name: string;
  email: string;
}

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Ativo" },
  { value: "INVITED", label: "Convidado (ainda não acessou)" },
  { value: "SUSPENDED", label: "Suspenso" },
  { value: "INACTIVE", label: "Inativo" },
];

const STATUS_PILL: Record<string, string> = {
  INACTIVE: "bg-gray-200 text-gray-600",
  SUSPENDED: "bg-red-100 text-red-700",
  INVITED: "bg-blue-100 text-blue-700",
};

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
  SUSPENDED: "Suspenso",
  INVITED: "Convidado",
};

/** Revogar é definitivo: o agente nunca aparece só como "inativo". */
function statusLabel(kind: string, status: string): string {
  if (isAgentKind(kind) && status === "INACTIVE") return "Revogado";
  return STATUS_LABEL[status] ?? status;
}

type AgentAction = "activate" | "suspend" | "revoke";

const AGENT_ACTION_COPY: Record<
  AgentAction,
  { verb: string; message: string; variant: "danger" | "warning" | "info" }
> = {
  activate: {
    verb: "Ativar",
    message:
      "O agente passa a constar como ativo, com os departamentos e as permissões do cadastro.",
    variant: "info",
  },
  suspend: {
    verb: "Suspender",
    message:
      "O agente perde o acesso até ser ativado de novo. O cadastro e as permissões continuam guardados.",
    variant: "warning",
  },
  revoke: {
    verb: "Revogar",
    message:
      "A revogação é definitiva: este agente não volta a ser ativado nem editado. O cadastro continua na lista, para histórico.",
    variant: "danger",
  },
};

const TRANSFER_ITEMS: Array<{ key: keyof PendingItemsSummary; label: string }> =
  [
    { key: "actions", label: "Ações" },
    { key: "processes", label: "Processos" },
    { key: "deadlines", label: "Prazos" },
    { key: "hearings", label: "Audiências" },
    { key: "agreements", label: "Acordos" },
    { key: "attendances", label: "Atendimentos" },
  ];

interface UserManagerProps {
  currentUserId: number;
}

export default function UserManager({ currentUserId }: UserManagerProps) {
  const [users, setUsers] = useState<UserListItemDTO[] | null>(null);
  const [roles, setRoles] = useState<RoleSummaryDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [basicUsers, setBasicUsers] = useState<BasicUser[]>([]);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [transferTarget, setTransferTarget] = useState<{
    user: UserListItemDTO;
    content: { posts: number; leadNotes: number };
  } | null>(null);

  const [agents, setAgents] = useState<AgentCapabilityDTO | null>(null);
  const [agentAction, setAgentAction] = useState<{
    user: UserListItemDTO;
    action: AgentAction;
  } | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState("");
  const [agentNotice, setAgentNotice] = useState("");

  const loadUsers = useCallback(() => {
    fetch("/api/painel/usuarios")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setUsers(d?.users ?? []);
        setAgents(d?.agents ?? null);
      })
      .catch(() => setUsers([]));
  }, []);

  // O botão que abriu a confirmação recebe o foco de volta ao fechar.
  const agentTrigger = useRef<HTMLElement | null>(null);
  const askAgentAction = (user: UserListItemDTO, action: AgentAction) => {
    agentTrigger.current = document.activeElement as HTMLElement | null;
    setAgentError("");
    setAgentNotice("");
    setAgentAction({ user, action });
  };
  const closeAgentAction = () => {
    setAgentAction(null);
    requestAnimationFrame(() => agentTrigger.current?.focus());
  };

  async function runAgentAction() {
    if (!agentAction) return;
    const { user, action } = agentAction;
    setAgentBusy(true);
    setAgentError("");
    try {
      const res = await fetch(`/api/painel/usuarios/${user.id}/status-agente`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setAgentError(data.error || "Não foi possível mudar o agente.");
        return;
      }
      const done = {
        activate: "ativado",
        suspend: "suspenso",
        revoke: "revogado",
      };
      setAgentNotice(`Agente "${user.name}" ${done[action]}.`);
      closeAgentAction();
      loadUsers();
    } catch {
      setAgentError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setAgentBusy(false);
    }
  }

  const toggleActive = useCallback(
    async (u: UserListItemDTO) => {
      const activating = u.status !== "ACTIVE";
      const label = activating ? "reativar" : "desativar";
      if (!confirm(`Confirma ${label} o usuário "${u.name}"?`)) return;
      setTogglingId(u.id);
      try {
        // Precisa do detalhe completo antes de salvar — `updateUserSchema`
        // exige jobRoleId/departamento/superior/etc.; mandar só {status}
        // apagaria esses vínculos (viram `null` pelos defaults do schema).
        const detailRes = await fetch(`/api/painel/usuarios/${u.id}`);
        if (!detailRes.ok) throw new Error();
        const { user: detail }: { user: UserDetailDTO } =
          await detailRes.json();
        const res = await fetch(`/api/painel/usuarios/${u.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: detail.name,
            email: detail.email,
            phone: detail.phone || undefined,
            jobRoleId: detail.jobRoleId ?? undefined,
            primaryDepartmentId: detail.primaryDepartmentId ?? undefined,
            additionalDepartmentIds: detail.additionalDepartmentIds,
            managerId: detail.managerId ?? undefined,
            bookable: detail.bookable,
            adminNotes: detail.adminNotes || undefined,
            status: activating ? "ACTIVE" : "INACTIVE",
            // `permissions` fica de fora de propósito: vazio não apaga os
            // overrides existentes do usuário (diferente do Cargo).
          }),
        });
        if (res.ok) {
          loadUsers();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || `Não foi possível ${label} o usuário.`);
        }
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setTogglingId(null);
      }
    },
    [loadUsers],
  );

  /** Exclui; se o servidor responder que há conteúdo em cascata (artigos do
   * blog / anotações de CRM), abre o modal para escolher quem recebe e
   * repete a chamada com o destino. */
  const runDelete = useCallback(
    async (u: UserListItemDTO, transferContentTo?: number) => {
      setDeletingId(u.id);
      try {
        const url = transferContentTo
          ? `/api/painel/usuarios/${u.id}?transferContentTo=${transferContentTo}`
          : `/api/painel/usuarios/${u.id}`;
        const res = await fetch(url, { method: "DELETE" });
        if (res.ok) {
          setTransferTarget(null);
          loadUsers();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data.needsContentTransfer) {
          setTransferTarget({ user: u, content: data.content });
          return;
        }
        alert(data.error || "Não foi possível excluir o usuário.");
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setDeletingId(null);
      }
    },
    [loadUsers],
  );

  const remove = useCallback(
    (u: UserListItemDTO) => {
      if (
        !confirm(
          `Excluir DEFINITIVAMENTE o usuário "${u.name}" (${u.email})?\n\nEsta ação não pode ser desfeita. Processos, ações e acordos sob responsabilidade dele continuam existindo, mas ficam SEM responsável.\n\nPara preservar o vínculo histórico, use Desativar.`,
        )
      )
        return;
      runDelete(u);
    },
    [runDelete],
  );

  useEffect(() => {
    loadUsers();
    fetch("/api/painel/cargos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRoles(d?.roles ?? []))
      .catch(() => {});
    fetch("/api/painel/departamentos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDepartments(d?.departments ?? []))
      .catch(() => {});
    fetch("/api/painel/usuarios/basico")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBasicUsers(d?.users ?? []))
      .catch(() => {});
  }, [loadUsers]);

  const q = query.trim().toLowerCase();
  const filtered = (users ?? []).filter((u) => {
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      (isAgentKind(u.kind)
        ? "agente de ia".includes(q)
        : u.email.toLowerCase().includes(q)) ||
      (u.jobRoleName ?? "").toLowerCase().includes(q) ||
      (u.primaryDepartmentName ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            aria-label="Buscar usuários"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, e-mail, cargo…"
            className={`${inputCls} pl-9`}
          />
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setEditingId("new")}
        >
          Novo usuário
        </Button>
      </div>

      <p
        role="status"
        className={agentNotice ? "mb-3 text-sm text-gray-800" : "sr-only"}
      >
        {agentNotice}
      </p>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Cargo</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">
                Departamento
              </th>
              <th className="hidden px-4 py-3 font-medium lg:table-cell">
                Superior
              </th>
              <th className="px-4 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users === null ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-600">
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-medium text-gray-900">{u.name}</p>
                      {u.id === currentUserId && (
                        <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700">
                          você
                        </span>
                      )}
                      {isAgentKind(u.kind) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                          <Bot className="h-3 w-3" aria-hidden="true" />
                          agente de IA
                        </span>
                      )}
                      {u.status !== "ACTIVE" && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] ${STATUS_PILL[u.status] ?? "bg-gray-200 text-gray-600"}`}
                        >
                          {statusLabel(u.kind, u.status)}
                        </span>
                      )}
                      {u.hasCustomPermissions && !isAgentKind(u.kind) && (
                        <span
                          title="Tem permissões personalizadas além do cargo"
                          className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700"
                        >
                          personalizado
                        </span>
                      )}
                      {u.accessUnderReview && (
                        <span
                          title="Sem acesso neste escritório até você revisar e salvar o cargo desta pessoa"
                          className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] text-red-700"
                        >
                          acesso em revisão
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs text-gray-600 ${isAgentKind(u.kind) ? "" : "break-all"}`}
                    >
                      {isAgentKind(u.kind) ? "Conta sem login" : u.email}
                    </p>
                    {u.primaryDepartmentName ? (
                      <p className="text-xs text-gray-600 md:hidden">
                        {u.primaryDepartmentName}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {u.jobRoleName ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                        <ShieldCheck className="h-3 w-3" />
                        {u.jobRoleName}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="hidden px-4 py-3 text-gray-600 md:table-cell">
                    {u.primaryDepartmentName ?? "—"}
                  </td>
                  <td className="hidden px-4 py-3 text-gray-600 lg:table-cell">
                    {u.managerName ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingId(u.id)}
                        title="Editar"
                        aria-label={`Editar ${u.name}`}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {isAgentKind(u.kind) ? (
                        agents?.canManage &&
                        u.status !== "INACTIVE" && (
                          <AgentRowActions
                            user={u}
                            canActivate={agents.enabled}
                            onAction={(action) => askAgentAction(u, action)}
                          />
                        )
                      ) : u.id !== currentUserId ? (
                        <>
                          <button
                            onClick={() => toggleActive(u)}
                            disabled={togglingId === u.id}
                            title={
                              u.status === "ACTIVE" ? "Desativar" : "Reativar"
                            }
                            aria-label={`${u.status === "ACTIVE" ? "Desativar" : "Reativar"} ${u.name}`}
                            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {togglingId === u.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Power className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            onClick={() => remove(u)}
                            // Feature-049.5B: só exclui quem já foi desativado.
                            disabled={
                              deletingId === u.id ||
                              !DELETABLE_STATUSES.includes(u.status)
                            }
                            title={
                              DELETABLE_STATUSES.includes(u.status)
                                ? "Excluir definitivamente"
                                : "Desative o usuário antes de excluir"
                            }
                            aria-label={
                              DELETABLE_STATUSES.includes(u.status)
                                ? "Excluir definitivamente"
                                : "Desative o usuário antes de excluir"
                            }
                            className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === u.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingId !== null && (
        <UserDrawer
          userId={editingId === "new" ? null : editingId}
          currentUserId={currentUserId}
          roles={roles}
          departments={departments}
          basicUsers={basicUsers}
          agents={agents}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            setEditingId(null);
            loadUsers();
          }}
        />
      )}

      {agentAction && (
        <ConfirmDialog
          isOpen
          onClose={closeAgentAction}
          onConfirm={runAgentAction}
          title={`${AGENT_ACTION_COPY[agentAction.action].verb} o agente "${agentAction.user.name}"?`}
          message={AGENT_ACTION_COPY[agentAction.action].message}
          confirmText={AGENT_ACTION_COPY[agentAction.action].verb}
          variant={AGENT_ACTION_COPY[agentAction.action].variant}
          loading={agentBusy}
        >
          {agentError ? (
            <p role="alert" className="mt-3 text-sm font-medium text-red-700">
              {agentError}
            </p>
          ) : null}
        </ConfirmDialog>
      )}

      {transferTarget && (
        <TransferContentModal
          target={transferTarget}
          candidates={basicUsers.filter((b) => b.id !== transferTarget.user.id)}
          busy={deletingId === transferTarget.user.id}
          onCancel={() => setTransferTarget(null)}
          onConfirm={(toUserId) => runDelete(transferTarget.user, toUserId)}
        />
      )}
    </div>
  );
}

const AGENT_BUTTON =
  "inline-flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark disabled:cursor-not-allowed disabled:opacity-50";

/** Ativar/suspender e revogar um agente de IA na lista. */
function AgentRowActions({
  user,
  canActivate,
  onAction,
}: {
  user: UserListItemDTO;
  canActivate: boolean;
  onAction: (action: AgentAction) => void;
}) {
  const active = user.status === "ACTIVE";
  const toggle = active ? "Suspender" : "Ativar";
  const unavailable = !active && !canActivate;
  return (
    <>
      <button
        type="button"
        onClick={() => onAction(active ? "suspend" : "activate")}
        disabled={unavailable}
        title={
          unavailable
            ? "Agentes de IA não estão incluídos no plano"
            : `${toggle} agente`
        }
        aria-label={`${toggle} ${user.name}`}
        className={`${AGENT_BUTTON} hover:text-amber-700`}
      >
        <Power className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onAction("revoke")}
        title="Revogar agente (definitivo)"
        aria-label={`Revogar ${user.name}`}
        className={`${AGENT_BUTTON} hover:text-red-700`}
      >
        <Ban className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );
}

/** Pergunta para quem vão os artigos do blog / anotações de CRM antes de
 * excluir o usuário — sem isso o banco apagaria esse conteúdo em cascata. */
function TransferContentModal({
  target,
  candidates,
  busy,
  onCancel,
  onConfirm,
}: {
  target: {
    user: UserListItemDTO;
    content: { posts: number; leadNotes: number };
  };
  candidates: BasicUser[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (toUserId: number) => void;
}) {
  const [toUserId, setToUserId] = useState("");
  const { user, content } = target;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-bold text-gray-900">
            Transferir conteúdo antes de excluir
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-gray-600">
            <strong>{user.name}</strong> tem conteúdo que seria apagado junto
            com o usuário:
          </p>
          <ul className="list-inside list-disc text-sm text-gray-700">
            {content.posts > 0 && (
              <li>
                {content.posts} artigo(s) do blog — passam a ter o novo autor
                escolhido abaixo
              </li>
            )}
            {content.leadNotes > 0 && (
              <li>{content.leadNotes} anotação(ões) em leads do CRM</li>
            )}
          </ul>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Transferir para
            </label>
            <Select
              value={toUserId}
              onChange={(e) => setToUserId(e.target.value)}
              placeholder="Selecione o novo autor…"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </Select>
          </div>

          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            Ao confirmar, o conteúdo é transferido e o usuário é excluído
            definitivamente. A ação não pode ser desfeita.
          </p>
        </div>

        <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={!toUserId}
            loading={busy}
            onClick={() => onConfirm(Number(toUserId))}
          >
            Transferir e excluir
          </Button>
        </div>
      </div>
    </div>
  );
}

function TempPasswordPanel({ password }: { password: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-amber-900">
        <AlertTriangle className="h-4 w-4" /> Senha temporária gerada
      </p>
      <p className="mt-0.5 text-xs text-amber-700">
        Entregue com segurança à pessoa — não será exibida novamente. Ela
        precisará trocá-la no primeiro acesso.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <code className="flex-1 select-all rounded border border-amber-200 bg-white px-2 py-1.5 font-mono text-sm text-gray-800">
          {password}
        </code>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            navigator.clipboard.writeText(password).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}

const STATUS_HEADER_PILL: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  INVITED: "bg-blue-50 text-blue-800 ring-blue-200",
  SUSPENDED: "bg-red-50 text-red-800 ring-red-200",
  INACTIVE: "bg-gray-100 text-gray-700 ring-gray-200",
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Cadastro/edição de usuário em gaveta lateral (Etapa 2): abas Dados gerais,
 * Organização, Permissões e Segurança; Salvar/Cancelar sempre visíveis no
 * rodapé; aviso de alterações não salvas ao fechar. O payload enviado é o
 * mesmo de antes (`buildUserPayload`) e nada é concedido sem clique.
 */
export function UserDrawer({
  userId,
  currentUserId,
  roles,
  departments,
  basicUsers,
  agents = null,
  onClose,
  onSaved,
}: {
  userId: number | null;
  currentUserId: number;
  roles: RoleSummaryDTO[];
  departments: DepartmentDTO[];
  basicUsers: BasicUser[];
  /** Cadastro de agentes de IA: plano e permissão de quem está na tela. */
  agents?: AgentCapabilityDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = userId === null;
  const isSelf = userId === currentUserId;
  const idPrefix = useId();
  const titleId = `${idPrefix}-titulo`;
  const panelRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(!isNew);
  const [loadFailed, setLoadFailed] = useState(false);
  const [detail, setDetail] = useState<UserDetailDTO | null>(null);
  const [initial, setInitial] = useState<UserFormState>(EMPTY_USER_FORM);
  const [form, setForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [tab, setTab] = useState<UserTabId>("geral");
  const [formError, setFormError] = useState<UserFormError | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // A5.7: o servidor devolve `code: "QUOTA_EXCEEDED"` quando o plano não tem
  // mais vaga; a tela mostra o aviso com o caminho de contratação.
  const [quotaHit, setQuotaHit] = useState(false);
  const [createdTempPassword, setCreatedTempPassword] = useState<string | null>(
    null,
  );

  const [resetting, setResetting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [resetPasswordReveal, setResetPasswordReveal] = useState<string | null>(
    null,
  );
  const [showTransfer, setShowTransfer] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const set = <K extends keyof UserFormState>(
    key: K,
    value: UserFormState[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    const field = key === "primaryDepartmentId" ? "departamento" : key;
    if (formError && field === formError.field) setFormError(null);
  };

  const dirty = !createdTempPassword && isFormDirty(initial, form);
  const changedTabs = dirtyTabs(initial, form);
  const summary = summarizeGrants(form.grants);
  const isAgent = form.kind === "AI";
  const offerAgent = isNew && !!agents?.enabled && agents.canManage;
  const agentLocked = !isAgent
    ? null
    : form.status === "INACTIVE"
      ? "Este agente foi revogado. O cadastro fica aqui só para consulta."
      : agents?.canManage
        ? null
        : "Só um administrador do escritório pode alterar agentes de IA.";

  useEffect(() => {
    if (isNew) return;
    setLoading(true);
    setLoadFailed(false);
    fetch(`/api/painel/usuarios/${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user: UserDetailDTO } | null) => {
        if (!d) {
          setLoadFailed(true);
          return;
        }
        const next = formFromDetail(d.user);
        setDetail(d.user);
        setInitial(next);
        setForm(next);
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, [userId, isNew]);

  // Onde o foco estava ao pedir para fechar: volta para lá em "Continuar
  // editando" (sem isso o foco cairia no <body>, fora da gaveta).
  const focusBeforeConfirm = useRef<HTMLElement | null>(null);
  const requestClose = useCallback(() => {
    if (saving) return;
    if (dirty) {
      focusBeforeConfirm.current = document.activeElement as HTMLElement;
      setConfirmDiscard(true);
    } else onClose();
  }, [dirty, onClose, saving]);
  const keepEditing = () => {
    setConfirmDiscard(false);
    const target = focusBeforeConfirm.current;
    requestAnimationFrame(() => {
      if (target && panelRef.current?.contains(target)) target.focus();
      else panelRef.current?.focus();
    });
  };

  // Esc fecha (pedindo confirmação se houver alteração); o aviso do navegador
  // cobre recarregar/fechar a aba com alteração pendente.
  const latest = useRef({ requestClose, blocked: false });
  useEffect(() => {
    latest.current = {
      requestClose,
      blocked: confirmDiscard || showTransfer,
    };
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !latest.current.blocked) {
        event.preventDefault();
        latest.current.requestClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /** Mantém o Tab dentro da gaveta enquanto ela está aberta. */
  function trapFocus(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) return;
    const nodes = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((el) => el.offsetParent !== null);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function loadRoleTemplate(id: string) {
    if (!id) {
      set("grants", {});
      return;
    }
    const res = await fetch(`/api/painel/cargos/${id}`);
    if (!res.ok) return;
    const d: { role: RoleDTO } = await res.json();
    set("grants", roleGrantsToMap(d.role.permissions));
  }

  function handleJobRoleChange(value: string) {
    set("jobRoleId", value);
    if (isNew) {
      const role = roles.find((r) => r.id.toString() === value);
      set("bookable", role?.name === "Advogado");
      loadRoleTemplate(value);
    }
  }

  function toggleAdditionalDept(id: number) {
    set(
      "additionalDepartmentIds",
      form.additionalDepartmentIds.includes(id)
        ? form.additionalDepartmentIds.filter((x) => x !== id)
        : [...form.additionalDepartmentIds, id],
    );
  }

  function focusField(field: UserFormError["field"]) {
    requestAnimationFrame(() =>
      document.getElementById(`${idPrefix}-${field}`)?.focus(),
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setQuotaHit(false);
    const invalid = validateUserForm(form);
    if (invalid) {
      setFormError(invalid);
      setTab(invalid.tab);
      focusField(invalid.field);
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const res = await fetch(
        isNew ? "/api/painel/usuarios" : `/api/painel/usuarios/${userId}`,
        {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isAgent ? buildAgentPayload(form) : buildUserPayload(form),
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setQuotaHit(data.code === "QUOTA_EXCEEDED");
        setError(data.error || "Não foi possível salvar o cadastro.");
        return;
      }
      if (isNew && data.tempPassword) {
        setCreatedTempPassword(data.tempPassword);
        return;
      }
      onSaved();
    } catch {
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword() {
    if (!userId) return;
    if (
      !confirm(
        `Gerar uma nova senha temporária para ${form.name}? A senha atual deixará de funcionar.`,
      )
    )
      return;
    setResetting(true);
    const res = await fetch(`/api/painel/usuarios/${userId}/resetar-senha`, {
      method: "POST",
    });
    setResetting(false);
    const data = await res.json().catch(() => ({}));
    if (res.ok) setResetPasswordReveal(data.tempPassword);
    else alert(data.error || "Não foi possível redefinir a senha.");
  }

  async function handleRevokeSessions() {
    if (!userId) return;
    if (
      !confirm(
        `Revogar todas as sessões ativas de ${form.name}? A pessoa precisará entrar novamente.`,
      )
    )
      return;
    setRevoking(true);
    const res = await fetch(`/api/painel/usuarios/${userId}/revogar-sessoes`, {
      method: "POST",
    });
    setRevoking(false);
    if (res.ok) {
      alert("Sessões revogadas.");
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível revogar as sessões.");
    }
  }

  const pendingTotal = detail
    ? TRANSFER_ITEMS.reduce((sum, i) => sum + detail.pendingItems[i.key], 0)
    : 0;
  const roleName = roles.find((r) => r.id.toString() === form.jobRoleId)?.name;
  const departmentName = departments.find(
    (d) => d.id.toString() === form.primaryDepartmentId,
  )?.name;
  const newLabel = isAgent ? "Novo agente de IA" : "Novo usuário";
  const displayName = form.name.trim() || (isNew ? newLabel : "");
  // Agente só recebe departamento ativo; um desativado que ele já tem continua
  // visível, para não sumir sem aviso.
  const selectableDepartments = isAgent
    ? departments.filter(
        (d) =>
          d.isActive ||
          d.id.toString() === initial.primaryDepartmentId ||
          initial.additionalDepartmentIds.includes(d.id),
      )
    : departments;
  const fieldId = (name: string) => `${idPrefix}-${name}`;
  const invalidProps = (field: UserFormError["field"]) =>
    formError?.field === field
      ? {
          "aria-invalid": true as const,
          "aria-describedby": `${fieldId(field)}-erro`,
        }
      : {};
  const fieldError = (field: UserFormError["field"]) =>
    formError?.field === field ? (
      <p
        id={`${fieldId(field)}-erro`}
        className="mt-1 text-xs font-medium text-red-700"
      >
        {formError.message}
      </p>
    ) : null;

  const panelProps = (id: UserTabId) => ({
    role: "tabpanel" as const,
    id: `${idPrefix}-panel-${id}`,
    "aria-labelledby": `${idPrefix}-tab-${id}`,
    hidden: tab !== id,
    className: "space-y-4",
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end" data-overlay="modal">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black/40"
        onClick={requestClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapFocus}
        className="relative flex h-full w-full max-w-2xl overflow-hidden bg-white [flex-direction:column] shadow-xl focus:outline-none"
      >
        <div
          data-drawer-header
          className="flex items-start gap-3 border-b border-gray-100 px-4 py-4 sm:px-6"
        >
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white ring-2 ring-secondary/60"
          >
            {isAgent ? (
              <Bot className="h-5 w-5" />
            ) : form.name.trim() ? (
              initialsOf(form.name)
            ) : (
              <UserRound className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-600">
              {isNew
                ? newLabel
                : isAgent
                  ? "Editar agente de IA"
                  : "Editar usuário"}
            </p>
            <h2
              id={titleId}
              className="truncate text-lg font-bold text-gray-900"
              title={displayName}
            >
              {displayName || "Usuário"}
            </h2>
            {!isNew && !isAgent && form.email ? (
              <p className="truncate text-sm text-gray-600" title={form.email}>
                {form.email}
              </p>
            ) : null}
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 ring-1 ${STATUS_HEADER_PILL[form.status] ?? STATUS_HEADER_PILL.INACTIVE}`}
              >
                {statusLabel(form.kind, form.status)}
              </span>
              {isSelf && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-800 ring-1 ring-blue-200">
                  você
                </span>
              )}
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-gray-800 ring-1 ring-gray-200">
                <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {isAgent ? "Conta sem login" : (roleName ?? "Sem cargo")}
                </span>
              </span>
              <span className="max-w-full truncate rounded-full bg-gray-100 px-2 py-0.5 text-gray-800 ring-1 ring-gray-200">
                {departmentName ?? "Sem departamento"}
              </span>
            </div>
            {detail && !isAgent && (
              <p className="mt-1 text-xs text-gray-600">
                {detail.lastLoginAt
                  ? `Último acesso: ${new Date(detail.lastLoginAt).toLocaleString("pt-BR")}`
                  : "Nunca acessou"}
                {detail.mustChangePassword &&
                  " · precisa trocar a senha no próximo login"}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={requestClose}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {loading ? (
          <div
            className="flex flex-1 items-center justify-center text-gray-500"
            role="status"
          >
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            <span className="sr-only">Carregando usuário…</span>
          </div>
        ) : loadFailed ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p role="alert" className="text-sm text-gray-700">
              Não foi possível carregar este usuário. Verifique sua conexão e
              tente de novo.
            </p>
            <Button type="button" variant="secondary" onClick={onClose}>
              Fechar
            </Button>
          </div>
        ) : createdTempPassword ? (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            <p className="text-sm text-gray-700" role="status">
              Usuário <strong>{form.name}</strong> criado com sucesso.
            </p>
            <TempPasswordPanel password={createdTempPassword} />
            <Button fullWidth onClick={onSaved}>
              Concluir
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            noValidate
            className="flex min-h-0 flex-1 overflow-hidden [flex-direction:column]"
          >
            <UserTabs
              tabs={isAgent ? AGENT_USER_TABS : VISIBLE_USER_TABS}
              active={tab}
              onChange={setTab}
              idPrefix={idPrefix}
              dirty={changedTabs}
              errorTab={formError?.tab ?? null}
              counts={{ permissoes: String(summary.granted) }}
            />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
              {error && quotaHit ? (
                <div className="mb-4">
                  <LimitReachedNotice
                    resource={isAgent ? "aiAgents" : "users"}
                    message={error}
                  />
                </div>
              ) : error ? (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {error}
                </div>
              ) : null}

              {agentLocked ? (
                <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {agentLocked}
                </p>
              ) : null}

              <div {...panelProps("geral")}>
                {offerAgent && (
                  <fieldset>
                    <legend className="mb-1 text-sm font-medium text-gray-800">
                      Tipo de conta
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(
                        [
                          ["HUMAN", "Pessoa", "Entra com e-mail e senha."],
                          [
                            "AI",
                            "Agente de IA",
                            `Sem login. ${agents.used} de ${agents.limit} em uso.`,
                          ],
                        ] as const
                      ).map(([kind, label, hint]) => (
                        <label
                          key={kind}
                          className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-secondary-dark ${
                            form.kind === kind
                              ? "border-primary bg-primary/5"
                              : "border-gray-300"
                          }`}
                        >
                          <input
                            type="radio"
                            name={fieldId("kind")}
                            value={kind}
                            checked={form.kind === kind}
                            onChange={() => {
                              setForm((current) => withKind(current, kind));
                              setFormError(null);
                            }}
                            className="mt-0.5"
                          />
                          <span>
                            <span className="font-medium text-gray-900">
                              {label}
                            </span>
                            <span className="block text-xs text-gray-600">
                              {hint}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                {isAgent && isNew && (
                  <p className="text-xs text-gray-600">
                    O agente nasce suspenso e sem nenhuma permissão. Depois de
                    salvar, ative-o na lista.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={fieldId("name")}
                      className="mb-1 block text-sm font-medium text-gray-800"
                    >
                      Nome <span className="text-red-700">*</span>
                    </label>
                    <input
                      id={fieldId("name")}
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      disabled={agentLocked !== null}
                      required
                      autoComplete="off"
                      className={inputCls}
                      {...invalidProps("name")}
                    />
                    {fieldError("name")}
                  </div>
                  {!isAgent && (
                    <>
                      <div>
                        <label
                          htmlFor={fieldId("email")}
                          className="mb-1 block text-sm font-medium text-gray-800"
                        >
                          E-mail <span className="text-red-700">*</span>
                        </label>
                        <input
                          id={fieldId("email")}
                          type="email"
                          value={form.email}
                          onChange={(e) => set("email", e.target.value)}
                          required
                          autoComplete="off"
                          className={inputCls}
                          {...invalidProps("email")}
                        />
                        {fieldError("email")}
                      </div>
                      <div>
                        <label
                          htmlFor={fieldId("phone")}
                          className="mb-1 block text-sm font-medium text-gray-800"
                        >
                          Telefone{" "}
                          <span className="font-normal text-gray-600">
                            (opcional)
                          </span>
                        </label>
                        <input
                          id={fieldId("phone")}
                          type="tel"
                          value={form.phone}
                          onChange={(e) => set("phone", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={fieldId("status")}
                          className="mb-1 block text-sm font-medium text-gray-800"
                        >
                          Status
                        </label>
                        <Select
                          id={fieldId("status")}
                          value={form.status}
                          onChange={(e) => set("status", e.target.value)}
                          disabled={isSelf}
                          placeholder=""
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                        {isSelf && (
                          <p className="mt-1 text-xs text-gray-600">
                            Você não pode desativar/suspender a si mesmo.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {!isAgent && pendingTotal > 0 && form.status !== "ACTIVE" && (
                  <p className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    Este usuário ainda tem {pendingTotal} item(ns) sob
                    responsabilidade. Considere transferir antes de salvar a
                    desativação.
                    <button
                      type="button"
                      onClick={() => setTab("seguranca")}
                      className="font-semibold underline"
                    >
                      Ver em Segurança
                    </button>
                  </p>
                )}

                {!isAgent && (
                  <label className="flex items-start gap-2 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      checked={form.bookable}
                      onChange={(e) => set("bookable", e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    Disponível para agendamento (seleção de advogados)
                  </label>
                )}

                <div>
                  <label
                    htmlFor={fieldId("notes")}
                    className="mb-1 block text-sm font-medium text-gray-800"
                  >
                    Observações administrativas{" "}
                    <span className="font-normal text-gray-600">
                      {isAgent
                        ? "(opcional)"
                        : "(opcional, não visível ao usuário)"}
                    </span>
                  </label>
                  <textarea
                    id={fieldId("notes")}
                    value={form.adminNotes}
                    onChange={(e) => set("adminNotes", e.target.value)}
                    disabled={agentLocked !== null}
                    rows={3}
                    className={inputCls}
                  />
                </div>
              </div>

              <div {...panelProps("organizacao")}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {!isAgent && (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor={fieldId("cargo")}
                        className="mb-1 block text-sm font-medium text-gray-800"
                      >
                        Cargo
                      </label>
                      <Select
                        id={fieldId("cargo")}
                        value={form.jobRoleId}
                        onChange={(e) => handleJobRoleChange(e.target.value)}
                        disabled={isSelf}
                        placeholder="Nenhum (sem permissões)"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                            {!r.isActive ? " (inativo)" : ""}
                          </option>
                        ))}
                      </Select>
                      <p className="mt-1 text-xs text-gray-600">
                        {isSelf
                          ? "Você não pode alterar o próprio cargo."
                          : isNew
                            ? "O cargo traz as permissões padrão; elas aparecem na aba Permissões para você revisar antes de salvar."
                            : "Trocar o cargo não muda as permissões já definidas. Para aplicar o padrão do cargo, use a aba Permissões."}
                      </p>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor={fieldId("departamento")}
                      className="mb-1 block text-sm font-medium text-gray-800"
                    >
                      Departamento principal
                      {isAgent && <span className="text-red-700"> *</span>}
                    </label>
                    <Select
                      id={fieldId("departamento")}
                      value={form.primaryDepartmentId}
                      onChange={(e) =>
                        set("primaryDepartmentId", e.target.value)
                      }
                      placeholder={isAgent ? "Selecione…" : "Nenhum"}
                      disabled={agentLocked !== null}
                      {...invalidProps("departamento")}
                    >
                      {selectableDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {!d.isActive ? " (inativo)" : ""}
                        </option>
                      ))}
                    </Select>
                    {fieldError("departamento")}
                  </div>
                  {!isAgent && (
                    <div>
                      <label
                        htmlFor={fieldId("superior")}
                        className="mb-1 block text-sm font-medium text-gray-800"
                      >
                        Superior
                      </label>
                      <Select
                        id={fieldId("superior")}
                        value={form.managerId}
                        onChange={(e) => set("managerId", e.target.value)}
                        placeholder="Nenhum"
                      >
                        {basicUsers
                          .filter((u) => u.id !== userId)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                      </Select>
                    </div>
                  )}
                </div>

                {isAgent && (
                  <p className="text-xs text-gray-600">
                    O agente só alcança os departamentos marcados aqui, dentro
                    das permissões concedidas.
                  </p>
                )}
                {selectableDepartments.length > 0 && (
                  <fieldset>
                    <legend className="mb-1 text-sm font-medium text-gray-800">
                      {isAgent
                        ? "Outros departamentos autorizados"
                        : "Departamentos adicionais"}{" "}
                      <span className="font-normal text-gray-600">
                        (opcional)
                      </span>
                    </legend>
                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                      {selectableDepartments
                        .filter(
                          (d) => d.id.toString() !== form.primaryDepartmentId,
                        )
                        .map((d) => (
                          <label
                            key={d.id}
                            className={`flex items-center gap-2 text-sm text-gray-800 ${isAgent ? "min-h-11" : "min-h-8"}`}
                          >
                            <input
                              type="checkbox"
                              checked={form.additionalDepartmentIds.includes(
                                d.id,
                              )}
                              onChange={() => toggleAdditionalDept(d.id)}
                              disabled={agentLocked !== null}
                              className="rounded"
                            />
                            {d.name}
                          </label>
                        ))}
                    </div>
                  </fieldset>
                )}
              </div>

              <div {...panelProps("permissoes")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="max-w-md text-xs text-gray-600">
                    {isAgent
                      ? "O agente só faz o que estiver marcado aqui. Usuários, cargos, configurações e importação de dados não podem ser concedidos."
                      : "O que estiver marcado aqui é o acesso desta pessoa. Nada é aplicado até você salvar."}
                  </p>
                  {!isNew && !isAgent && (
                    <button
                      type="button"
                      disabled={!form.jobRoleId}
                      onClick={() => loadRoleTemplate(form.jobRoleId)}
                      className="rounded text-xs font-semibold text-primary underline underline-offset-2 hover:text-primary-dark disabled:cursor-not-allowed disabled:text-gray-500 disabled:no-underline"
                    >
                      Carregar padrão do cargo selecionado
                    </button>
                  )}
                </div>
                <PermissionMatrix
                  grants={form.grants}
                  onChange={(next) => set("grants", next)}
                  {...(isAgent
                    ? {
                        catalog: AGENT_RESOURCE_CATALOG,
                        scopes: AGENT_SCOPES,
                        disabled: agentLocked !== null,
                      }
                    : {})}
                />
              </div>

              {!isAgent && (
                <div {...panelProps("seguranca")}>
                  <div>
                    <label
                      htmlFor={fieldId("password")}
                      className="mb-1 block text-sm font-medium text-gray-800"
                    >
                      {isNew ? "Senha inicial" : "Nova senha"}{" "}
                      <span className="font-normal text-gray-600">
                        (opcional)
                      </span>
                    </label>
                    <PasswordInput
                      id={fieldId("password")}
                      value={form.password}
                      onChange={(e) => set("password", e.target.value)}
                      minLength={8}
                      autoComplete="new-password"
                      placeholder={
                        isNew
                          ? "Deixe em branco para gerar uma temporária"
                          : "Deixe em branco para manter a atual"
                      }
                      className={inputCls}
                      {...invalidProps("password")}
                    />
                    {fieldError("password") ?? (
                      <p className="mt-1 text-xs text-gray-600">
                        Mínimo de 8 caracteres.
                        {isNew
                          ? " Sem senha, o LegisPro gera uma temporária e a mostra uma única vez."
                          : ""}
                      </p>
                    )}
                  </div>

                  {!isNew && detail && (
                    <div className="space-y-3 border-t border-gray-100 pt-4">
                      <h3 className="text-sm font-semibold text-gray-900">
                        Acesso e pendências
                      </h3>
                      {resetPasswordReveal && (
                        <TempPasswordPanel password={resetPasswordReveal} />
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<KeyRound className="h-4 w-4" />}
                          loading={resetting}
                          onClick={handleResetPassword}
                        >
                          Redefinir senha
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<ShieldOff className="h-4 w-4" />}
                          loading={revoking}
                          onClick={handleRevokeSessions}
                        >
                          Revogar sessões
                        </Button>
                        {pendingTotal > 0 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                            onClick={() => setShowTransfer(true)}
                          >
                            Transferir responsabilidades ({pendingTotal})
                          </Button>
                        )}
                      </div>
                      {pendingTotal > 0 && form.status !== "ACTIVE" && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-800">
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          Este usuário ainda tem {pendingTotal} item(ns) sob
                          responsabilidade. Considere transferir antes de salvar
                          a desativação.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              data-drawer-footer
              className="flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white px-4 py-3 sm:px-6"
            >
              <p
                className="mr-auto min-w-0 text-xs"
                role="status"
                aria-live="polite"
              >
                {dirty ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-secondary-dark"
                    />
                    Alterações não salvas
                  </span>
                ) : (
                  <span className="text-gray-600">
                    Nenhuma alteração pendente
                  </span>
                )}
              </p>
              <div className="flex w-full gap-3 sm:w-auto">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={requestClose}
                  disabled={saving}
                  className="flex-1 sm:flex-none"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  disabled={agentLocked !== null || (!isNew && !dirty)}
                  title={
                    !isNew && !dirty
                      ? "Nenhuma alteração para salvar"
                      : undefined
                  }
                  className="flex-1 sm:flex-none"
                >
                  Salvar
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmDiscard}
        onClose={keepEditing}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
        title="Descartar alterações?"
        message="Há alterações não salvas neste usuário. Se sair agora, elas serão perdidas."
        confirmText="Descartar e sair"
        cancelText="Continuar editando"
        variant="warning"
      />

      {showTransfer && detail && userId && (
        <TransferModal
          userId={userId}
          userName={detail.name}
          pendingItems={detail.pendingItems}
          basicUsers={basicUsers}
          onClose={() => setShowTransfer(false)}
          onDone={() => {
            setShowTransfer(false);
            fetch(`/api/painel/usuarios/${userId}`)
              .then((r) => (r.ok ? r.json() : null))
              .then(
                (d: { user: UserDetailDTO } | null) => d && setDetail(d.user),
              );
          }}
        />
      )}
    </div>
  );
}

function TransferModal({
  userId,
  userName,
  pendingItems,
  basicUsers,
  onClose,
  onDone,
}: {
  userId: number;
  userName: string;
  pendingItems: PendingItemsSummary;
  basicUsers: BasicUser[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [toUserId, setToUserId] = useState("");
  const [items, setItems] = useState<string[]>(
    TRANSFER_ITEMS.filter((i) => pendingItems[i.key] > 0).map((i) => i.key),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!toUserId || items.length === 0) return;
    setSaving(true);
    setError("");
    const res = await fetch(`/api/painel/usuarios/${userId}/transferir`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toUserId: Number(toUserId), items }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Não foi possível transferir.");
      return;
    }
    onDone();
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 font-bold text-gray-900">
          Transferir responsabilidades
        </h3>
        <p className="mb-1 text-sm text-gray-500">
          De {userName} para outro usuário ativo.
        </p>
        <p className="mb-4 text-xs text-gray-400">
          Move TODOS os itens de cada tipo marcado, inclusive os já concluídos —
          não só os em aberto mostrados entre parênteses.
        </p>
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <Select
            value={toUserId}
            onChange={(e) => setToUserId(e.target.value)}
            placeholder="Selecione o destino"
          >
            {basicUsers
              .filter((u) => u.id !== userId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </Select>
          <div className="space-y-1.5">
            {TRANSFER_ITEMS.filter((i) => pendingItems[i.key] > 0).map((i) => (
              <label
                key={i.key}
                className="flex items-center gap-2 text-sm text-gray-700"
              >
                <input
                  type="checkbox"
                  checked={items.includes(i.key)}
                  onChange={() =>
                    setItems((prev) =>
                      prev.includes(i.key)
                        ? prev.filter((x) => x !== i.key)
                        : [...prev, i.key],
                    )
                  }
                  className="rounded"
                />
                {i.label}{" "}
                <span className="text-gray-400">
                  ({pendingItems[i.key]} em aberto)
                </span>
              </label>
            ))}
          </div>
          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              fullWidth
              loading={saving}
              disabled={!toUserId || items.length === 0}
            >
              Transferir
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
