"use client";

/**
 * Sino de notificações do escritório (Feature-053.4): contador de não lidas e
 * atalho para a central. O servidor soma os avisos jurídicos do LegisPro
 * (Etapa 3C/A5, cada pessoa) e os da LeadForge (só administrador); aqui só se
 * mostra. Aba escondida não consulta. Com erro, o contador some — o ícone da
 * central continua no cabeçalho.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";

export const NOTIFICACOES_MUDOU = "legispro:notificacoes-mudou";
const POLL_MS = 60_000;

export default function NotificacoesBell() {
  const [unread, setUnread] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    if (document.hidden) return;
    try {
      const res = await fetch("/api/painel/notificacoes?modo=contagem", {
        cache: "no-store",
      });
      if (!res.ok) {
        setUnread(null);
        return;
      }
      const body = (await res.json()) as {
        available?: boolean;
        unread?: number;
      };
      setUnread(
        body.available && typeof body.unread === "number" ? body.unread : null,
      );
    } catch {
      // indisponível: o sino fica como estava
    }
  }, []);

  useEffect(() => {
    void carregar();
    const timer = window.setInterval(() => void carregar(), POLL_MS);
    const aoVoltar = () => void carregar();
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener(NOTIFICACOES_MUDOU, aoVoltar);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener(NOTIFICACOES_MUDOU, aoVoltar);
    };
  }, [carregar]);

  const count = unread ?? 0;

  return (
    <Link
      href="/painel/notificacoes"
      aria-label={
        count > 0
          ? `Central de notificações — ${count} não lida(s)`
          : "Central de notificações"
      }
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-legis-mist hover:bg-neutral-white/10 hover:text-neutral-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-secondary"
    >
      <Inbox className="h-5 w-5" aria-hidden="true" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold leading-none text-legis-navy"
        >
          {count > 9 ? "9+" : count}
        </span>
      ) : null}
    </Link>
  );
}
