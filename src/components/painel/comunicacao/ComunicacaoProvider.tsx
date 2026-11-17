"use client";

/**
 * Anúncios e novidades da LeadForge no painel (Bug-033). Busca uma vez por
 * carregamento do painel e reparte entre a faixa/cartão/popup e o botão de
 * Novidades do cabeçalho. Falha ao carregar ou ao gravar nunca interrompe o
 * trabalho: os avisos simplesmente não aparecem.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface PanelAnnouncement {
  id: string;
  format: "STRIP" | "CORNER" | "MODAL";
  title: string;
  body: string;
  linkLabel: string | null;
  linkUrl: string | null;
  /** Feature-039: documento HTML isolado, ou null (anúncio só de texto). */
  frameHtml: string | null;
  /** Feature-038.4: imagem (URL absoluta da LeadForge), ou null. */
  imageUrl: string | null;
}

export interface PanelNewsItem {
  id: string;
  title: string;
  body: string;
  linkLabel: string | null;
  linkUrl: string | null;
  publishedAt: string;
  read: boolean;
}

interface ComunicacaoValue {
  announcements: PanelAnnouncement[];
  news: PanelNewsItem[];
  unread: number;
  dismiss: (id: string) => void;
  markNewsRead: () => void;
}

const EMPTY: ComunicacaoValue = {
  announcements: [],
  news: [],
  unread: 0,
  dismiss: () => {},
  markNewsRead: () => {},
};

const Ctx = createContext<ComunicacaoValue>(EMPTY);

export const useComunicacao = () => useContext(Ctx);

function post(body: unknown) {
  void fetch("/api/painel/comunicacao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {});
}

export function ComunicacaoProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [announcements, setAnnouncements] = useState<PanelAnnouncement[]>([]);
  const [news, setNews] = useState<PanelNewsItem[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/painel/comunicacao");
        if (!res.ok) return;
        const body = await res.json();
        if (!alive) return;
        if (Array.isArray(body?.announcements)) {
          setAnnouncements(body.announcements);
        }
        if (Array.isArray(body?.news)) setNews(body.news);
      } catch {
        // Silencioso: sem avisos nesta visita.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    // Some na hora; a gravação é secundária.
    setAnnouncements((current) => current.filter((item) => item.id !== id));
    post({ action: "dismiss", id });
  }, []);

  // Abrir a lista zera o contador; a marca "Novo" fica visível nesta visita
  // para ninguém perder o que é recente (mesma regra do LeadForge Flow).
  const [seen, setSeen] = useState(false);
  const pending = news.filter((item) => !item.read).length;

  const markNewsRead = useCallback(() => {
    if (seen || pending === 0) return;
    setSeen(true);
    post({ action: "read_news" });
  }, [seen, pending]);

  const value = useMemo<ComunicacaoValue>(
    () => ({
      announcements,
      news,
      unread: seen ? 0 : pending,
      dismiss,
      markNewsRead,
    }),
    [announcements, news, seen, pending, dismiss, markNewsRead],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
