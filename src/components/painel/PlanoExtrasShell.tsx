"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";

export const ACAO_LEADFORGE =
  "inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export type PonteResposta<T> = {
  available: boolean;
  planoUrl: string | null;
  /** Conta sem cobrança. A tela de plano explica a isenção. */
  exempt?: boolean;
} & Partial<T>;

/**
 * Casca das telas "Plano e cobrança" e "Upgrade e serviços extras": seta de
 * voltar, título e os estados carregando / indisponível / sucesso. Os dados
 * vêm da LeadForge pela API do painel; a tela só os mostra.
 */
export default function PlanoExtrasShell<T>({
  titulo,
  endpoint,
  largura = "max-w-4xl",
  children,
}: {
  titulo: string;
  endpoint: string;
  /** Classe de largura máxima do conteúdo (a de upgrade usa grade de cartões). */
  largura?: string;
  children: (data: PonteResposta<T>) => ReactNode;
}) {
  const [data, setData] = useState<PonteResposta<T> | null>(null);
  const [erro, setErro] = useState(false);

  const carregar = useCallback(
    (silent = false) => {
      if (!silent) {
        setErro(false);
        setData(null);
      }
      fetch(endpoint, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("falha"))))
        .then((body: PonteResposta<T>) => {
          setErro(false);
          setData(body);
        })
        .catch(() => {
          if (!silent) setErro(true);
        });
    },
    [endpoint],
  );

  useEffect(() => carregar(), [carregar]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") carregar(true);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [carregar]);

  return (
    <div className={`${largura} space-y-6`}>
      <div>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">{titulo}</h1>
      </div>
      {erro || (data && !data.available) ? (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-700"
        >
          <p>
            Não foi possível carregar estas informações agora. Tente de novo em
            instantes.
          </p>
          <button
            type="button"
            onClick={() => carregar()}
            className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50"
          >
            Tentar de novo
          </button>
        </div>
      ) : !data ? (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </p>
      ) : (
        children(data)
      )}
    </div>
  );
}

/** Cartão branco de seção, com título. */
export function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-gray-900">{titulo}</h2>
      <div className="mt-3 text-sm text-gray-700">{children}</div>
    </section>
  );
}
