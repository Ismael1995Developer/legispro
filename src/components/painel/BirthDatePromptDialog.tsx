"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { hasOtherOpenModal, hasPriorityPrompt } from "./panel-shell-behavior";
import Link from "next/link";
import { BrDateInput } from "@/components/ui/BrDateInput";

/**
 * Feature-074 (LeadForge): lembrete OPCIONAL da data de nascimento, só na
 * página inicial do painel. O servidor decide se é hora (máx. 3 vezes, 48 h
 * entre elas) e reserva para esta aba; a exibição só conta depois que a
 * janela apareceu. Esc, fechar e "Agora não" = esperar 48 h. Nada daqui vai
 * para análise ou log.
 */

const API = "/api/painel/perfil/nascimento/lembrete";

async function post(body: object): Promise<Response> {
  return fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const BIRTH_DATE_PROMPT_TITLE = "Quer informar sua data de nascimento?";
export const BIRTH_DATE_PROMPT_TEXT =
  "Usamos essa informação para calcular sua idade. O preenchimento é opcional. Você também pode fazer isso pelo perfil.";

/** Espera as outras janelas do painel abrirem antes de decidir. */
const SETTLE_MS = 2500;

export default function BirthDatePromptDialog() {
  const [token, setToken] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const textId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  // Reserva no servidor (uma aba só). Falha = não mostra nada.
  // Nunca por cima de outra janela (configuração inicial, permissões...): a
  // primeira experiência não é interrompida. Sem exibição, nada é consumido;
  // a reserva vence sozinha e a pergunta fica para o próximo uso.
  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      // Feature-077: o popup dos dados cadastrais tem prioridade.
      if (cancel || hasOtherOpenModal(document) || hasPriorityPrompt(document))
        return;
      post({ op: "reservar" })
        .then((r) => (r.ok ? r.json() : { token: null }))
        .then((b: { token?: string | null }) => {
          if (
            !cancel &&
            b.token &&
            !hasOtherOpenModal(document) &&
            !hasPriorityPrompt(document)
          ) {
            setToken(b.token);
            setOpen(true);
          }
        })
        .catch(() => undefined);
    }, SETTLE_MS);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Só conta a exibição com a janela na tela.
  useEffect(() => {
    if (!open || !token) return;
    void post({ op: "exibido", token }).catch(() => undefined);
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open, token]);

  const answer = useCallback(
    async (acao: "depois" | "recusar" | "salvar") => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const res = await post(
          acao === "salvar"
            ? { op: "responder", acao, data: date }
            : { op: "responder", acao },
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          blocked?: boolean;
        };
        if (res.ok) {
          setOpen(false);
          return;
        }
        if (body.blocked) {
          window.location.assign("/painel/login");
          return;
        }
        setError(body.error ?? "Não foi possível salvar.");
      } catch {
        setError("Erro de conexão. Tente novamente.");
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [date],
  );

  // Esc = "Agora não"; Tab fica dentro da janela; rolagem do fundo travada.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void answer("depois");
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, answer]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) void answer("depois");
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {BIRTH_DATE_PROMPT_TITLE}
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={() => void answer("depois")}
            className="-m-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-500 hover:text-gray-800 focus-visible:outline focus-visible:outline-2"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <p id={textId} className="mt-2 text-sm text-gray-600">
          {BIRTH_DATE_PROMPT_TEXT.replace(
            " Você também pode fazer isso pelo perfil.",
            "",
          )}{" "}
          Você também pode fazer isso pelo{" "}
          <Link href="/painel/perfil" className="underline">
            perfil
          </Link>
          .
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (date) void answer("salvar");
          }}
        >
          <div>
            <label
              htmlFor="lembrete-nascimento"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Data de nascimento
            </label>
            <BrDateInput
              id="lembrete-nascimento"
              autoComplete="bday"
              value={date}
              onChange={setDate}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="submit"
              disabled={busy || !date}
              className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-white disabled:opacity-60"
            >
              Salvar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void answer("depois")}
              className="min-h-11 rounded-lg border border-gray-300 px-4 text-gray-700"
            >
              Agora não
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void answer("recusar")}
              className="min-h-11 rounded-lg px-4 text-sm text-gray-600 underline"
            >
              Prefiro não informar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
