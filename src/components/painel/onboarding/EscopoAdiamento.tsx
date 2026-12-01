"use client";

import { createContext, useContext } from "react";
import type { EscopoAdiamento } from "@/lib/onboarding/adiamento";

/**
 * Usuário e escritório do painel, resolvidos no servidor pelo layout
 * protegido. Os avisos de onboarding usam isso para gravar o "continuar
 * depois" por pessoa e por escritório.
 */
const EscopoAdiamentoContext = createContext<EscopoAdiamento | null>(null);

export function EscopoAdiamentoProvider({
  value,
  children,
}: {
  value: EscopoAdiamento | null;
  children: React.ReactNode;
}) {
  return (
    <EscopoAdiamentoContext.Provider value={value}>
      {children}
    </EscopoAdiamentoContext.Provider>
  );
}

export function useEscopoAdiamento(): EscopoAdiamento | null {
  return useContext(EscopoAdiamentoContext);
}
