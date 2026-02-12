"use client";

import { useEffect, useState } from "react";

export default function DebugERPUrl() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Só executar no cliente
    if (typeof window === "undefined") return;

    // Só mostrar em desenvolvimento
    if (process.env.NODE_ENV !== "development") {
      return;
    }

    setMounted(true);
  }, []);

  // Não renderizar até estar montado no cliente para evitar diferenças de hidratação
  // Ou se não estiver em desenvolvimento
  if (!mounted || process.env.NODE_ENV !== "development") {
    return null;
  }

  const url =
    process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
    "https://erp-juridico.vercel.app";

  return (
    <div
      className="fixed bottom-4 right-4 bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-2 rounded-lg shadow-lg text-sm z-50"
      role="region"
      aria-label="Informações de debug do ERP"
    >
      <strong>Debug ERP URL:</strong>
      <br />
      {url}
    </div>
  );
}
