"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  UserPlus,
  ShieldCheck,
  User,
  Scale,
  CalendarCheck,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

export interface PanelUser {
  id: number;
  name: string;
  email: string;
  role: string;
  active: boolean;
  bookable: boolean;
  postCount: number;
}

interface UserManagerProps {
  users: PanelUser[];
  currentUserId: number;
}

const inputCls =
  "w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent";

// Os 3 perfis disponíveis.
const ROLE_OPTIONS = [
  { value: "AUTHOR", label: "Editor do blog (cria e edita artigos)" },
  { value: "LAWYER", label: "Advogado (recebe agendamentos)" },
  { value: "ADMIN", label: "Administrador (gerencia tudo)" },
];

function roleLabel(role: string) {
  if (role === "ADMIN") return "Administrador";
  if (role === "LAWYER") return "Advogado";
  return "Editor do blog";
}

export default function UserManager({
  users,
  currentUserId,
}: UserManagerProps) {
  const router = useRouter();

  // criação
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("AUTHOR");
  const [bookable, setBookable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // edição / exclusão
  const [editing, setEditing] = useState<PanelUser | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    const res = await fetch("/api/painel/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, role, bookable }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setSuccess(`Usuário ${data.user.name} criado com sucesso.`);
      setName("");
      setEmail("");
      setPassword("");
      setRole("AUTHOR");
      setBookable(false);
      router.refresh();
    } else {
      setError(data.error || "Não foi possível criar o usuário.");
    }
  };

  const handleDelete = async (u: PanelUser) => {
    if (
      !confirm(
        `Excluir o usuário "${u.name}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    setDeletingId(u.id);
    const res = await fetch(`/api/painel/usuarios/${u.id}`, {
      method: "DELETE",
    });
    setDeletingId(null);
    if (res.ok) {
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível excluir o usuário.");
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Usuários</h1>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        {/* Lista */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">Perfil</th>
                <th className="px-4 py-3 font-medium text-center">Artigos</th>
                <th className="px-4 py-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-gray-900">{u.name}</p>
                      {u.id === currentUserId && (
                        <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">
                          você
                        </span>
                      )}
                      {!u.active && (
                        <span className="text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded-full">
                          inativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          u.role === "ADMIN"
                            ? "bg-primary/10 text-primary"
                            : u.role === "LAWYER"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {u.role === "ADMIN" ? (
                          <ShieldCheck className="w-3 h-3" />
                        ) : u.role === "LAWYER" ? (
                          <Scale className="w-3 h-3" />
                        ) : (
                          <User className="w-3 h-3" />
                        )}
                        {roleLabel(u.role)}
                      </span>
                      {u.bookable && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-700"
                          title="Aparece na seleção de advogados do agendamento"
                        >
                          <CalendarCheck className="w-3 h-3" />
                          agendável
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">
                    {u.postCount}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditing(u)}
                        title="Editar"
                        className="p-2 text-gray-400 hover:text-primary rounded-lg hover:bg-gray-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        disabled={deletingId === u.id || u.id === currentUserId}
                        title={
                          u.id === currentUserId
                            ? "Você não pode excluir a si mesmo"
                            : "Excluir"
                        }
                        className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100 disabled:opacity-30 disabled:hover:text-gray-400 disabled:hover:bg-transparent"
                      >
                        {deletingId === u.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Formulário de criação */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 h-fit">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-primary" />
            Cadastrar usuário
          </h2>

          {error && (
            <div className="mb-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm px-3 py-2">
              {success}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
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
              <label className="block text-sm font-medium text-gray-700 mb-1">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Senha (mín. 8 caracteres)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Perfil
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className={inputCls}
              >
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            {role === "ADMIN" && (
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={bookable}
                  onChange={(e) => setBookable(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                Disponível para agendamento (aparece na seleção de advogados)
              </label>
            )}
            {role === "LAWYER" && (
              <p className="text-xs text-gray-400">
                Advogados sempre aparecem na seleção de agendamento.
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Cadastrar
            </button>
          </form>
        </div>
      </div>

      {/* Modal de edição */}
      {editing && (
        <EditUserModal
          user={editing}
          isSelf={editing.id === currentUserId}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Modal de edição ---------------- */

function EditUserModal({
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  user: PanelUser;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(user.active);
  const [bookable, setBookable] = useState(user.bookable);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const res = await fetch(`/api/painel/usuarios/${user.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        role,
        active,
        bookable,
        ...(password ? { password } : {}),
      }),
    });
    setSaving(false);
    if (res.ok) {
      onSaved();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Não foi possível salvar as alterações.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Editar usuário</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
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
            <label className="block text-sm font-medium text-gray-700 mb-1">
              E-mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Perfil
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={isSelf}
              className={`${inputCls} disabled:bg-gray-50 disabled:text-gray-400`}
            >
              {ROLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {isSelf && (
              <p className="text-xs text-gray-400 mt-1">
                Você não pode alterar o próprio perfil.
              </p>
            )}
          </div>
          {role === "ADMIN" && (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={bookable}
                onChange={(e) => setBookable(e.target.checked)}
                className="mt-0.5 rounded"
              />
              Disponível para agendamento (aparece na seleção de advogados)
            </label>
          )}
          {role === "LAWYER" && (
            <p className="text-xs text-gray-400">
              Advogados sempre aparecem na seleção de agendamento.
            </p>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nova senha (opcional)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              placeholder="Deixe em branco para manter a atual"
              className={inputCls}
            />
          </div>
          <label
            className={`flex items-center gap-2 text-sm ${
              isSelf ? "text-gray-400" : "text-gray-700"
            }`}
          >
            <input
              type="checkbox"
              checked={active}
              disabled={isSelf}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded"
            />
            Usuário ativo (pode acessar o painel)
          </label>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark hover:scale-105 active:scale-95 transition-all duration-150"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
