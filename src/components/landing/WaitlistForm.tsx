"use client";

import { useState, type FormEvent } from "react";
import { WAITLIST } from "./content";
import type { PublicWaitlist } from "@/lib/landing/waitlist";
import { getTurnstileToken } from "@/lib/security/turnstile-client";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-light";
const FIELD = `min-h-12 w-full rounded-xl border border-neutral-light bg-neutral-white px-4 text-base text-legis-ink ${FOCUS}`;

export default function WaitlistForm({
  list,
}: {
  list: PublicWaitlist | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [instagram, setInstagram] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  const open = list?.open === true;
  const consentText = list?.consentText ?? WAITLIST.consentFallback;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!open || !list || state === "sending") return;
    setState("sending");
    setMessage("");
    try {
      const turnstileToken = await getTurnstileToken();
      const response = await fetch("/api/landing/lista-espera", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          instagram,
          consent,
          consentVersion: list.consentVersion,
          turnstileToken,
          website,
        }),
      });
      if (response.ok) {
        setState("done");
        return;
      }
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      setMessage(body?.error ?? "Não foi possível enviar agora.");
      setState("error");
    } catch {
      setMessage("Não foi possível conectar. Verifique a internet.");
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <p
        role="status"
        className="rounded-2xl border border-neutral-light bg-neutral-white p-6 text-base leading-relaxed text-legis-ink"
      >
        Recebemos o seu cadastro. Quando houver promoção ou dias grátis, o aviso
        chega no seu e-mail.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {!open ? (
        <p role="status" className="text-sm text-legis-muted">
          A lista de espera não está recebendo cadastros agora.
        </p>
      ) : null}
      <div>
        <label
          htmlFor="wl-nome"
          className="mb-1 block text-sm font-semibold text-legis-ink"
        >
          Nome
        </label>
        <input
          id="wl-nome"
          name="name"
          autoComplete="name"
          maxLength={100}
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={FIELD}
        />
      </div>
      <div>
        <label
          htmlFor="wl-email"
          className="mb-1 block text-sm font-semibold text-legis-ink"
        >
          E-mail
        </label>
        <input
          id="wl-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={200}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={FIELD}
        />
      </div>
      <div>
        <label
          htmlFor="wl-instagram"
          className="mb-1 block text-sm font-semibold text-legis-ink"
        >
          Instagram
        </label>
        <input
          id="wl-instagram"
          name="instagram"
          autoComplete="off"
          maxLength={40}
          required
          placeholder="@escritorio"
          value={instagram}
          onChange={(event) => setInstagram(event.target.value)}
          className={FIELD}
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
      >
        <label htmlFor="wl-website">Não preencha este campo</label>
        <input
          id="wl-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-legis-muted">
        <input
          type="checkbox"
          className={`mt-1 h-4 w-4 shrink-0 ${FOCUS}`}
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          required
        />
        <span>{consentText}</span>
      </label>
      {message ? (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={!open || state === "sending"}
        className={`inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-legis-navy px-6 py-3 text-base text-neutral-white transition hover:bg-legis-blue disabled:opacity-60 ${FOCUS}`}
      >
        {state === "sending" ? "Enviando…" : "Entrar na lista de espera"}
      </button>
    </form>
  );
}
