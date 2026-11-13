"use client";

import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { iaBlocker } from "@/lib/ia/proposal";

/**
 * Peças da IA no Legispro (Feature-027.5). A IA sempre PROPÕE: o resultado
 * aparece aqui e só entra no sistema quando a pessoa aplica e salva pelo fluxo
 * normal. Sem IA disponível (desligada, sem termos, sem modelo), as peças
 * somem ou explicam o que falta, com link para "Plano, extras e serviços".
 */

export interface IaStatusView {
  available: boolean;
  planoUrl: string | null;
  enabled?: boolean;
  termsAccepted?: boolean;
  balanceCents?: number;
  models?: { id: string; label: string }[];
}

interface IaRunView {
  output: string;
  cadastro?: Record<string, string>;
  costCents: number;
  balanceCents: number;
}

let statusPromise: Promise<IaStatusView> | null = null;

/** Uma consulta por página (as peças da mesma tela compartilham). */
export function useIaStatus(): IaStatusView | null {
  const [status, setStatus] = useState<IaStatusView | null>(null);
  useEffect(() => {
    let active = true;
    statusPromise ??= fetch("/api/painel/ia/status", { cache: "no-store" })
      .then(async (res) =>
        res.ok
          ? ((await res.json()) as IaStatusView)
          : { available: false, planoUrl: null },
      )
      .catch(() => ({ available: false, planoUrl: null }));
    void statusPromise.then((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return status;
}

/** Só para testes: esquece o status em cache. */
export function resetIaStatusCache() {
  statusPromise = null;
}

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export async function runIaRequest(
  body: Record<string, unknown>,
): Promise<{ ok: true; data: IaRunView } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/painel/ia/executar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      return {
        ok: false,
        error:
          typeof data.error === "string"
            ? data.error
            : "Não foi possível usar a IA agora.",
      };
    }
    statusPromise = null; // saldo mudou
    return { ok: true, data: data as unknown as IaRunView };
  } catch {
    return { ok: false, error: "Erro de rede ao usar a IA." };
  }
}

function Blocked({
  message,
  planoUrl,
}: {
  message: string;
  planoUrl: string | null;
}) {
  return (
    <p className="text-xs text-amber-700">
      {message}
      {planoUrl ? (
        <>
          {" "}
          <a
            href={planoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline"
          >
            Abrir
          </a>
        </>
      ) : null}
    </p>
  );
}

const linkCls =
  "inline-flex items-center gap-1 font-medium text-violet-700 hover:underline disabled:opacity-50";

/** "Resumir com IA" numa publicação; "Usar como nota" leva o resumo à triagem. */
export function ResumoPublicacaoIA({
  publicationId,
  onUseAsNote,
}: {
  publicationId: number;
  onUseAsNote?: (text: string) => void;
}) {
  const status = useIaStatus();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IaRunView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blocker = iaBlocker(status);
  if (blocker === "unavailable") return null;

  async function summarize() {
    setBusy(true);
    setError(null);
    const r = await runIaRequest({
      task: "resumo_publicacao",
      publicationId,
    });
    setBusy(false);
    if (r.ok) setResult(r.data);
    else setError(r.error);
  }

  return (
    <div className="mt-2 text-xs">
      {blocker ? (
        <Blocked message={blocker} planoUrl={status?.planoUrl ?? null} />
      ) : (
        <button
          type="button"
          className={linkCls}
          disabled={busy}
          onClick={() => void summarize()}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          Resumir com IA
        </button>
      )}
      {error ? <p className="mt-1 text-rose-700">{error}</p> : null}
      {result ? (
        <div className="mt-2 rounded-lg border border-violet-100 bg-violet-50/60 p-3">
          <p className="mb-1 text-[10px] font-semibold uppercase text-violet-700">
            Sugestão da IA — confira com o texto original
          </p>
          <p className="whitespace-pre-wrap text-gray-700">{result.output}</p>
          <p className="mt-2 text-[10px] text-gray-500">
            Custo {brl(result.costCents)} · saldo {brl(result.balanceCents)}
          </p>
          <div className="mt-2 flex gap-3">
            {onUseAsNote ? (
              <button
                type="button"
                className={linkCls}
                onClick={() => {
                  onUseAsNote(result.output.slice(0, 2000));
                  setResult(null);
                }}
              >
                Usar como nota
              </button>
            ) : null}
            <button
              type="button"
              className="text-gray-500 hover:text-gray-800"
              onClick={() => setResult(null)}
            >
              Fechar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** "Corrigir com IA" de um texto; "Usar texto corrigido" devolve à tela. */
export function CorrigirTextoIA({
  value,
  onApply,
}: {
  value: string;
  onApply: (text: string) => void;
}) {
  const status = useIaStatus();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IaRunView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blocker = iaBlocker(status);
  if (blocker === "unavailable") return null;

  async function correct() {
    setBusy(true);
    setError(null);
    const r = await runIaRequest({ task: "corrigir_texto", text: value });
    setBusy(false);
    if (r.ok) setResult(r.data);
    else setError(r.error);
  }

  return (
    <div className="mt-1 text-xs">
      {blocker ? (
        <Blocked message={blocker} planoUrl={status?.planoUrl ?? null} />
      ) : (
        <button
          type="button"
          className={linkCls}
          disabled={busy || value.trim().length < 3}
          onClick={() => void correct()}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          Corrigir com IA
        </button>
      )}
      {error ? <p className="mt-1 text-rose-700">{error}</p> : null}
      {result ? (
        <div className="mt-2 rounded-lg border border-violet-100 bg-violet-50/60 p-3">
          <p className="mb-1 text-[10px] font-semibold uppercase text-violet-700">
            Texto sugerido pela IA
          </p>
          <p className="whitespace-pre-wrap text-gray-700">{result.output}</p>
          <div className="mt-2 flex gap-3">
            <button
              type="button"
              className={linkCls}
              onClick={() => {
                onApply(result.output);
                setResult(null);
              }}
            >
              Usar texto corrigido
            </button>
            <button
              type="button"
              className="text-gray-500 hover:text-gray-800"
              onClick={() => setResult(null)}
            >
              Descartar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export const CADASTRO_LABELS: Record<string, string> = {
  type: "Tipo",
  name: "Nome",
  cpf: "CPF",
  cnpj: "CNPJ",
  rg: "RG",
  email: "E-mail",
  phone: "Telefone",
  cellphone: "Celular",
  birthDate: "Nascimento",
  maritalStatus: "Estado civil",
  profession: "Profissão",
  nationality: "Nacionalidade",
  zipCode: "CEP",
  address: "Endereço",
  number: "Número",
  complement: "Complemento",
  neighborhood: "Bairro",
  city: "Cidade",
  state: "UF",
};

/**
 * "Preencher com IA": a pessoa cola um texto (ficha, e-mail, documento
 * digitado); a IA propõe campos; ela marca quais aplicar no formulário. Nada é
 * salvo até ela salvar o cadastro.
 */
export function PreencherCadastroIA({
  onApply,
}: {
  onApply: (fields: Record<string, string>) => void;
}) {
  const status = useIaStatus();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<Record<string, string> | null>(null);
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const blocker = iaBlocker(status);
  if (blocker === "unavailable") return null;

  async function suggest() {
    setBusy(true);
    setError(null);
    const r = await runIaRequest({ task: "preencher_cadastro", text });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    const fields = r.data.cadastro ?? {};
    setProposal(fields);
    setChosen(Object.fromEntries(Object.keys(fields).map((k) => [k, true])));
    if (Object.keys(fields).length === 0) {
      setError("A IA não encontrou dados de cadastro neste texto.");
    }
  }

  return (
    <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-4 text-sm">
      <button
        type="button"
        className={linkCls}
        onClick={() => setOpen((v) => !v)}
      >
        <Sparkles className="h-4 w-4" /> Preencher com IA
      </button>
      {open ? (
        <div className="mt-3 space-y-2">
          {blocker ? (
            <Blocked message={blocker} planoUrl={status?.planoUrl ?? null} />
          ) : (
            <>
              <textarea
                aria-label="Texto com os dados do cliente"
                rows={4}
                maxLength={6000}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                placeholder="Cole aqui a ficha, o e-mail ou o texto com os dados do cliente."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                type="button"
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                disabled={busy || text.trim().length < 3}
                onClick={() => void suggest()}
              >
                {busy ? "Lendo…" : "Sugerir campos"}
              </button>
            </>
          )}
          {error ? <p className="text-xs text-rose-700">{error}</p> : null}
          {proposal && Object.keys(proposal).length > 0 ? (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase text-violet-700">
                Sugestão da IA — marque o que aplicar
              </p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {Object.entries(proposal).map(([key, value]) => (
                  <li key={key}>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={chosen[key] ?? false}
                        onChange={(e) =>
                          setChosen({ ...chosen, [key]: e.target.checked })
                        }
                      />
                      <span className="text-gray-500">
                        {CADASTRO_LABELS[key] ?? key}:
                      </span>{" "}
                      <span className="text-gray-800">{value}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="rounded-lg border border-violet-200 px-3 py-1.5 text-xs font-medium text-violet-700"
                onClick={() => {
                  onApply(
                    Object.fromEntries(
                      Object.entries(proposal).filter(([k]) => chosen[k]),
                    ),
                  );
                  setProposal(null);
                  setOpen(false);
                }}
              >
                Aplicar no formulário
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
