"use client";

/**
 * Guia Inteligente — estado do aprendizado da pessoa no painel.
 *
 * Carrega uma vez (`GET /api/painel/aprendizado`) e distribui para os balões
 * (`HelpHint`) e para Configurações → Aprendizado. Princípios:
 * - NUNCA bloqueia: enquanto não carregou, ou se falhar, nada abre sozinho e o
 *   resto do painel segue normal (a ajuda manual pelo ícone continua);
 * - o servidor é a fonte da verdade; a tela só atualiza otimisticamente;
 * - "já abriu sozinho nesta sessão" fica só na memória da aba: abrir sozinho
 *   uma vez por orientação, sem repetir a cada navegação.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { guideId, type GuideDefinition } from "@/lib/aprendizado/guides";

interface Learning {
  enabled: boolean;
  understood: string[];
}

export interface GuideContextValue {
  /** Carregou do servidor (antes disso nada abre sozinho). */
  ready: boolean;
  /** Orientações automáticas ligadas para a pessoa. */
  enabled: boolean;
  isUnderstood: (guide: GuideDefinition) => boolean;
  /** "Entendi": otimista; o servidor guarda por escritório, pessoa e versão. */
  markUnderstood: (guide: GuideDefinition) => void;
  setEnabled: (enabled: boolean) => Promise<void>;
  /** "Reiniciar aprendizado" da própria pessoa. */
  reset: () => Promise<void>;
  /** Já abriu sozinho nesta sessão de tela? */
  wasAutoShown: (guide: GuideDefinition) => boolean;
  markAutoShown: (guide: GuideDefinition) => void;
}

/** Sem provider (testes, páginas fora do painel): nada abre sozinho. */
const INERT: GuideContextValue = {
  ready: false,
  enabled: false,
  isUnderstood: () => false,
  markUnderstood: () => {},
  setEnabled: async () => {},
  reset: async () => {},
  wasAutoShown: () => false,
  markAutoShown: () => {},
};

const GuideContext = createContext<GuideContextValue>(INERT);

export function useGuide(): GuideContextValue {
  return useContext(GuideContext);
}

async function readLearning(res: Response): Promise<Learning | null> {
  if (!res.ok) return null;
  const data = (await res.json()) as Partial<Learning>;
  return {
    enabled: data.enabled !== false,
    understood: Array.isArray(data.understood) ? data.understood : [],
  };
}

export default function GuideProvider({ children }: { children: ReactNode }) {
  const [learning, setLearning] = useState<Learning | null>(null);
  const autoShown = useRef<Set<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/painel/aprendizado", { signal: controller.signal })
      .then(readLearning)
      .then((data) => {
        if (!controller.signal.aborted && data) setLearning(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const isUnderstood = useCallback(
    (guide: GuideDefinition) =>
      !!learning?.understood.includes(guideId(guide.key, guide.version)),
    [learning],
  );

  const markUnderstood = useCallback((guide: GuideDefinition) => {
    const id = guideId(guide.key, guide.version);
    setLearning((prev) =>
      prev && !prev.understood.includes(id)
        ? { ...prev, understood: [...prev.understood, id] }
        : prev,
    );
    fetch("/api/painel/aprendizado/orientacoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: guide.key, version: guide.version }),
    }).catch(() => {});
  }, []);

  const setEnabled = useCallback(async (enabled: boolean) => {
    setLearning((prev) => (prev ? { ...prev, enabled } : prev));
    try {
      const res = await fetch("/api/painel/aprendizado", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const data = await readLearning(res);
      if (data) setLearning(data);
    } catch {
      /* mantém o estado otimista; a próxima carga corrige */
    }
  }, []);

  const reset = useCallback(async () => {
    autoShown.current = new Set();
    try {
      const res = await fetch("/api/painel/aprendizado/reiniciar", {
        method: "POST",
      });
      const data = await readLearning(res);
      if (data) setLearning(data);
    } catch {
      /* silencioso: nada trava */
    }
  }, []);

  const value = useMemo<GuideContextValue>(
    () => ({
      ready: learning !== null,
      enabled: learning?.enabled ?? false,
      isUnderstood,
      markUnderstood,
      setEnabled,
      reset,
      wasAutoShown: (g) => autoShown.current.has(guideId(g.key, g.version)),
      markAutoShown: (g) => {
        autoShown.current.add(guideId(g.key, g.version));
      },
    }),
    [learning, isUnderstood, markUnderstood, setEnabled, reset],
  );

  return (
    <GuideContext.Provider value={value}>{children}</GuideContext.Provider>
  );
}
