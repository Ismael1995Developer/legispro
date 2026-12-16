"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BrDateInput } from "@/components/ui/BrDateInput";
import {
  ADULT_DECLARATION_TEXT,
  ADULT_DECLARATION_VERSION,
  checkBirthDate,
  parseBirthDate,
} from "@/lib/auth/age";

/**
 * Feature-049 (ECA Digital): declaração de maioridade obrigatória. A data de
 * nascimento é OPCIONAL (Feature-074); informada, a de menor de 18 é ENVIADA
 * e o servidor suspende a conta (decisão do dono).
 */
export default function CompletarCadastroForm({
  termsUrl,
}: {
  /** Termos de Uso no site da LeadForge (nulo sem a base configurada). */
  termsUrl: string | null;
}) {
  const router = useRouter();
  const [birthDate, setBirthDate] = useState("");
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [loading, setLoading] = useState(false);

  const check = birthDate ? checkBirthDate(birthDate, new Date()) : null;
  // Mensagem assim que a data é preenchida (não ao sair do campo): no "ao
  // sair", ela surgia no meio do clique na caixa e o clique se perdia.
  const dateWarning = check && !check.ok ? check.message : null;
  const ready =
    declared && (birthDate.trim() === "" || parseBirthDate(birthDate) !== null);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/painel/login");
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || loading) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/painel/perfil/maioridade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(birthDate.trim() ? { birthDate } : {}),
          adultDeclaration: declared,
          adultDeclarationVersion: ADULT_DECLARATION_VERSION,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        blocked?: boolean;
      };
      if (res.ok) {
        router.push("/painel");
        router.refresh();
        return;
      }
      if (data.blocked) setBlocked(true);
      setError(data.error || "Não foi possível salvar.");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (blocked) {
    return (
      <div className="space-y-5">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full rounded-lg border border-gray-300 py-3 font-semibold text-gray-700 hover:bg-gray-50"
        >
          Sair
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="birthDate"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Data de nascimento{" "}
          <span className="font-normal text-gray-500">(opcional)</span>
        </label>
        <BrDateInput
          id="birthDate"
          autoComplete="bday"
          value={birthDate}
          onChange={setBirthDate}
          error={dateWarning ?? undefined}
          withCalendar
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-transparent focus:ring-2 focus:ring-primary"
        />
      </div>

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          className="mt-1"
          checked={declared}
          onChange={(e) => setDeclared(e.target.checked)}
          required
        />
        <span>
          {ADULT_DECLARATION_TEXT}
          {termsUrl ? (
            <>
              {" "}
              <a
                href={termsUrl}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Ver Termos de Uso
              </a>
            </>
          ) : null}
        </span>
      </label>

      <button
        type="submit"
        disabled={!ready || loading}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
      >
        {loading && <Loader2 className="h-5 w-5 animate-spin" />}
        Salvar e continuar
      </button>
      <button
        type="button"
        onClick={() => void logout()}
        className="w-full text-sm text-gray-500 underline"
      >
        Sair
      </button>
    </form>
  );
}
