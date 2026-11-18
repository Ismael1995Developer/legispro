"use client";

import { useRef, useState, type FormEvent } from "react";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_LABEL,
  type SupportCategory,
} from "@/lib/ia/leadforge-client";

const FIELD =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
const BUTTON =
  "rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now()}${Math.random().toString(36).slice(2)}0000000000`;
}

type Status = { ok: boolean; text: string } | null;

async function post(url: string, body: unknown): Promise<Status> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return res.ok
      ? null
      : { ok: false, text: data.error ?? "Não foi possível enviar agora." };
  } catch {
    return { ok: false, text: "Não foi possível enviar agora." };
  }
}

/**
 * Configurações › Suporte (Feature-044): o escritório abre chamado (vira
 * ticket na LeadForge, resposta por e-mail) ou manda sugestão (vai para as
 * Ideias da LeadForge).
 */
export default function SuportePagina() {
  const [category, setCategory] = useState<SupportCategory>("PROBLEM");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [ticketStatus, setTicketStatus] = useState<Status>(null);
  const [sendingTicket, setSendingTicket] = useState(false);
  const ticketKey = useRef(newKey());

  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [ideaStatus, setIdeaStatus] = useState<Status>(null);
  const [sendingIdea, setSendingIdea] = useState(false);

  async function sendTicket(e: FormEvent) {
    e.preventDefault();
    setSendingTicket(true);
    setTicketStatus(null);
    const error = await post("/api/painel/suporte", {
      category,
      subject,
      description,
      idempotencyKey: ticketKey.current,
    });
    setSendingTicket(false);
    if (error) {
      setTicketStatus(error);
      return;
    }
    ticketKey.current = newKey();
    setSubject("");
    setDescription("");
    setTicketStatus({
      ok: true,
      text: "Chamado aberto. A equipe da LeadForge responde pelo e-mail do titular do escritório.",
    });
  }

  async function sendIdea(e: FormEvent) {
    e.preventDefault();
    setSendingIdea(true);
    setIdeaStatus(null);
    const error = await post("/api/painel/suporte/sugestao", {
      title,
      description: idea,
    });
    setSendingIdea(false);
    if (error) {
      setIdeaStatus(error);
      return;
    }
    setTitle("");
    setIdea("");
    setIdeaStatus({ ok: true, text: "Sugestão enviada. Obrigado!" });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Suporte</h1>
      </header>

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Abrir chamado</h2>
        <p className="mt-1 text-sm text-gray-600">
          Algo não funciona ou tem dúvida sobre cobrança e plano? A equipe da
          LeadForge recebe o chamado e responde pelo e-mail do titular do
          escritório (o seu nome vai junto no chamado).
        </p>
        <form onSubmit={sendTicket} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="suporte-categoria"
              className="mb-1 block text-xs text-gray-500"
            >
              Assunto do chamado
            </label>
            <select
              id="suporte-categoria"
              className={FIELD}
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportCategory)}
            >
              {SUPPORT_CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {SUPPORT_CATEGORY_LABEL[key]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="suporte-titulo"
              className="mb-1 block text-xs text-gray-500"
            >
              Título
            </label>
            <input
              id="suporte-titulo"
              className={FIELD}
              value={subject}
              maxLength={120}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>
          <div>
            <label
              htmlFor="suporte-descricao"
              className="mb-1 block text-xs text-gray-500"
            >
              Descreva o que aconteceu
            </label>
            <textarea
              id="suporte-descricao"
              className={FIELD}
              rows={5}
              value={description}
              maxLength={2000}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={sendingTicket} className={BUTTON}>
            {sendingTicket ? "Enviando…" : "Abrir chamado"}
          </button>
          {ticketStatus ? (
            <p
              role={ticketStatus.ok ? "status" : "alert"}
              className={`text-sm ${ticketStatus.ok ? "text-emerald-700" : "text-red-700"}`}
            >
              {ticketStatus.text}
            </p>
          ) : null}
        </form>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Enviar sugestão</h2>
        <p className="mt-1 text-sm text-gray-600">
          Tem uma ideia para o LegisPro? Ela vai direto para a lista de
          sugestões da LeadForge.
        </p>
        <form onSubmit={sendIdea} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="sugestao-titulo"
              className="mb-1 block text-xs text-gray-500"
            >
              Título da sugestão
            </label>
            <input
              id="sugestao-titulo"
              className={FIELD}
              value={title}
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label
              htmlFor="sugestao-descricao"
              className="mb-1 block text-xs text-gray-500"
            >
              Como ela ajudaria o escritório
            </label>
            <textarea
              id="sugestao-descricao"
              className={FIELD}
              rows={4}
              value={idea}
              maxLength={1000}
              onChange={(e) => setIdea(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={sendingIdea} className={BUTTON}>
            {sendingIdea ? "Enviando…" : "Enviar sugestão"}
          </button>
          {ideaStatus ? (
            <p
              role={ideaStatus.ok ? "status" : "alert"}
              className={`text-sm ${ideaStatus.ok ? "text-emerald-700" : "text-red-700"}`}
            >
              {ideaStatus.text}
            </p>
          ) : null}
        </form>
      </section>
    </div>
  );
}
