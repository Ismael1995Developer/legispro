"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { SurveyView } from "@/lib/ia/leadforge-client";

type Resposta = { available: boolean; survey?: SurveyView | null };

const ESCALA: Record<SurveyView["kind"], number[]> = {
  NPS: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  CSAT: [1, 2, 3, 4, 5],
};

/**
 * Pesquisa de satisfação do escritório (Feature-054.1). A LeadForge decide se
 * está devida (frequência, período, gatilho); aqui só se pergunta e se envia.
 * Sem incentivo, sem texto que sugira nota. "Agora não" esconde até recarregar
 * a sessão do navegador; a LeadForge continua a considerar a pesquisa devida.
 */
export default function PesquisaCard() {
  const [data, setData] = useState<Resposta | null>(null);
  const [nota, setNota] = useState<number | null>(null);
  const [comentario, setComentario] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState(false);
  const [oculto, setOculto] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("pesquisa:adiada") === "1") {
      setOculto(true);
      return;
    }
    let vivo = true;
    fetch("/api/painel/pesquisa", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && j && setData(j as Resposta))
      .catch(() => {
        // Indisponível não é erro para o usuário: o cartão não aparece.
      });
    return () => {
      vivo = false;
    };
  }, []);

  const enviar = useCallback(async () => {
    if (!data?.survey || nota === null) return;
    setErro(false);
    try {
      const res = await fetch("/api/painel/pesquisa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          surveyId: data.survey.surveyId,
          periodKey: data.survey.periodKey,
          score: nota,
          ...(comentario.trim() ? { comment: comentario.trim() } : {}),
        }),
      });
      if (!res.ok) throw new Error("api");
      setEnviado(true);
    } catch {
      setErro(true);
    }
  }, [data, nota, comentario]);

  if (oculto) return null;
  if (enviado) {
    return (
      <p
        role="status"
        className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
      >
        Obrigado pela sua resposta.
      </p>
    );
  }
  if (!data?.available || !data.survey) return null;

  const { survey } = data;
  return (
    <section
      aria-labelledby="pesquisa-titulo"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2 id="pesquisa-titulo" className="text-base font-semibold">
        {survey.question}
      </h2>
      <div
        role="radiogroup"
        aria-labelledby="pesquisa-titulo"
        className="mt-3 flex flex-wrap gap-1.5"
      >
        {ESCALA[survey.kind].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={nota === n}
            onClick={() => setNota(n)}
            className={`h-10 min-w-10 rounded-lg border px-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
              nota === n
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 hover:bg-slate-50"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      {nota !== null ? (
        <div className="mt-3 space-y-2">
          <label htmlFor="pesquisa-comentario" className="text-sm">
            Quer comentar? (opcional)
          </label>
          <textarea
            id="pesquisa-comentario"
            rows={2}
            maxLength={500}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      ) : null}
      {erro ? (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Não foi possível enviar agora. Tente de novo.
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          disabled={nota === null}
          onClick={() => void enviar()}
        >
          Enviar
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            sessionStorage.setItem("pesquisa:adiada", "1");
            setOculto(true);
          }}
        >
          Agora não
        </Button>
      </div>
    </section>
  );
}
