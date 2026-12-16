"use client";

import { useEffect, useState } from "react";
import { BrDateInput } from "@/components/ui/BrDateInput";

/**
 * Feature-074 (LeadForge): data de nascimento OPCIONAL no perfil. Se já
 * existe, só mostra (Feature-049, regra 10: correção pelo administrador).
 * Salvar aqui encerra os lembretes do painel.
 */
export default function BirthDateProfileField() {
  const [stored, setStored] = useState<string | null | undefined>(undefined);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/painel/perfil/nascimento")
      .then((r) => (r.ok ? r.json() : { birthDate: null }))
      .then((b: { birthDate?: string | null }) =>
        setStored(b.birthDate ?? null),
      )
      .catch(() => setStored(null));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!date || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/painel/perfil/nascimento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ birthDate: date }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        blocked?: boolean;
      };
      if (res.ok) {
        setStored(date);
        setMessage({ tone: "ok", text: "Data de nascimento salva." });
        return;
      }
      if (body.blocked) {
        window.location.assign("/painel/login");
        return;
      }
      setMessage({
        tone: "error",
        text: body.error ?? "Não foi possível salvar.",
      });
    } catch {
      setMessage({ tone: "error", text: "Erro de conexão. Tente novamente." });
    } finally {
      setBusy(false);
    }
  }

  if (stored === undefined) return null;

  return (
    <section
      aria-labelledby="perfil-nascimento"
      className="mx-auto mt-6 max-w-2xl rounded-xl border border-gray-200 bg-white p-6"
    >
      <h2
        id="perfil-nascimento"
        className="text-base font-semibold text-gray-900"
      >
        Data de nascimento{" "}
        <span className="font-normal text-gray-500">(opcional)</span>
      </h2>
      {stored ? (
        <p className="mt-2 text-sm text-gray-700">
          {stored.split("-").reverse().join("/")}. Para corrigir, fale com o
          administrador do escritório.
        </p>
      ) : (
        <form onSubmit={save} className="mt-3 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="perfil-nascimento-data" className="sr-only">
            Data de nascimento
          </label>
          <BrDateInput
            id="perfil-nascimento-data"
            autoComplete="bday"
            value={date}
            onChange={setDate}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 sm:max-w-xs"
          />
          <button
            type="submit"
            disabled={busy || !date}
            className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-white disabled:opacity-60"
          >
            Salvar
          </button>
        </form>
      )}
      {message ? (
        <p
          role={message.tone === "ok" ? "status" : "alert"}
          className={`mt-2 text-sm ${message.tone === "ok" ? "text-green-700" : "text-red-700"}`}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
