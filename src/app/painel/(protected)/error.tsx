"use client";

import { useEffect } from "react";

/**
 * Feature-031.6 — exceção numa tela do painel (ex.: coluna que a migration
 * ainda não criou). Sem este arquivo o usuário via a tela de erro padrão do
 * Next, sem o menu, sem saída e sem como tentar de novo. Aqui o menu e o
 * layout continuam de pé, e a mensagem não expõe detalhe técnico.
 */
export default function PainelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // O motivo real fica no log (com o digest para achar no servidor).
    console.error("[painel] erro na tela:", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center"
    >
      <h1 className="text-lg font-semibold text-gray-900">
        Não foi possível abrir esta tela
      </h1>
      <p className="mt-2 text-sm text-gray-600">
        Ocorreu um erro inesperado. Tente de novo; se continuar, avise o suporte
        {error.digest ? ` informando o código ${error.digest}` : ""}.
      </p>
      <div className="mt-4 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-neutral-white"
        >
          Tentar de novo
        </button>
        <a
          href="/painel/dashboard"
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
        >
          Ir para o início
        </a>
      </div>
    </div>
  );
}
