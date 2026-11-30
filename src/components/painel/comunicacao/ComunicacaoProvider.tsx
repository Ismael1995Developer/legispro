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

/** Aviso de manutenção programada (Feature-064). Datas em ISO (UTC). */
export interface PanelMaintenance {
  id: string;
  title: string;
  body: string;
  startsAt: string;
  endsAt: string | null;
  showPopup: boolean;
  publishedAt: string;
  /** false = desativado ou expirado (só histórico). */
  live: boolean;
}

export interface PanelMaintenanceHistory extends PanelMaintenance {
  seen: boolean;
  acknowledged: boolean;
}

interface ComunicacaoValue {
  announcements: PanelAnnouncement[];
  news: PanelNewsItem[];
  unread: number;
  dismiss: (id: string) => void;
  markNewsRead: () => void;
  /** Feature-064: histórico de manutenções e o pop-up desta carga. */
  maintenance: PanelMaintenanceHistory[];
  maintenancePopup: PanelMaintenance | null;
  markMaintenanceSeen: (id: string) => void;
  acknowledgeMaintenance: (id: string) => void;
}

const EMPTY: ComunicacaoValue = {
  announcements: [],
  news: [],
  unread: 0,
  dismiss: () => {},
  markNewsRead: () => {},
  maintenance: [],
  maintenancePopup: null,
  markMaintenanceSeen: () => {},
  acknowledgeMaintenance: () => {},
};

const Ctx = createContext<ComunicacaoValue>(EMPTY);

export const useComunicacao = () => useContext(Ctx);

const RETRY_MS = [2_000, 8_000];

/**
 * Grava em segundo plano. Falha de rede ou 5xx tenta de novo (2 s e 8 s);
 * 4xx não insiste. A tela nunca espera nem mostra erro: se tudo falhar, a
 * marca fica para a próxima carga do painel.
 */
function post(body: unknown, attempt = 0) {
  void fetch("/api/painel/comunicacao", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then((res) => {
      if (res.status >= 500) throw new Error(String(res.status));
    })
    .catch(() => {
      const wait = RETRY_MS[attempt];
      if (wait !== undefined) setTimeout(() => post(body, attempt + 1), wait);
    });
}

export function ComunicacaoProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [announcements, setAnnouncements] = useState<PanelAnnouncement[]>([]);
  const [news, setNews] = useState<PanelNewsItem[]>([]);
  const [maintenance, setMaintenance] = useState<PanelMaintenanceHistory[]>([]);
  const [maintenancePopup, setMaintenancePopup] =
    useState<PanelMaintenance | null>(null);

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
        if (Array.isArray(body?.maintenance)) setMaintenance(body.maintenance);
        if (
          body?.maintenancePopup &&
          typeof body.maintenancePopup === "object"
        ) {
          setMaintenancePopup(body.maintenancePopup);
        }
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

  // Feature-064: exibido = "visto" (o pop-up não volta sozinho em outra carga,
  // outra tela ou outro login), mas continua na tela até o usuário agir.
  const markMaintenanceSeen = useCallback((id: string) => {
    setMaintenance((current) =>
      current.map((item) => (item.id === id ? { ...item, seen: true } : item)),
    );
    post({ action: "maintenance_seen", id });
  }, []);

  // "Entendi", X ou Esc: some na hora e grava a ciência.
  const acknowledgeMaintenance = useCallback((id: string) => {
    setMaintenancePopup((current) => (current?.id === id ? null : current));
    setMaintenance((current) =>
      current.map((item) =>
        item.id === id ? { ...item, seen: true, acknowledged: true } : item,
      ),
    );
    post({ action: "maintenance_ack", id });
  }, []);

  const value = useMemo<ComunicacaoValue>(
    () => ({
      announcements,
      news,
      unread: seen ? 0 : pending,
      dismiss,
      markNewsRead,
      maintenance,
      maintenancePopup,
      markMaintenanceSeen,
      acknowledgeMaintenance,
    }),
    [
      announcements,
      news,
      seen,
      pending,
      dismiss,
      markNewsRead,
      maintenance,
      maintenancePopup,
      markMaintenanceSeen,
      acknowledgeMaintenance,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
