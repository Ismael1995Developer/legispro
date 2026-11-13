"use client";

import { useState } from "react";

/**
 * Faixa do modo suporte do Master da LeadForge (Feature-030): deixa claro que
 * a sessão é de outro escritório e somente leitura, e oferece sair.
 */
export default function SupportBanner({ tenantName }: { tenantName: string }) {
  const [leaving, setLeaving] = useState(false);
  async function leave() {
    setLeaving(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/painel/login");
    }
  }
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-sm font-medium text-black"
    >
      <span>
        Modo suporte da LeadForge em <strong>{tenantName}</strong> — somente
        leitura.
      </span>
      <button
        type="button"
        onClick={() => void leave()}
        disabled={leaving}
        className="rounded border border-black/40 px-3 py-1 hover:bg-black/10"
      >
        {leaving ? "Saindo…" : "Sair do modo suporte"}
      </button>
    </div>
  );
}
