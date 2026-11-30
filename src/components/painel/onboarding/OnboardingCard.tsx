"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OnboardingView } from "@/lib/ia/leadforge-client";
import { safePanelHref } from "@/lib/ia/panel-href";

type Resposta = { available: boolean } & Partial<OnboardingView>;

/**
 * Primeiros passos do escritório (Feature-052.4). A LeadForge decide o que está
 * concluído pelos dados reais do escritório; aqui só se mostra. Some quando
 * tudo está feito, quando a LeadForge não responde ou em "continuar depois".
 */
export default function OnboardingCard() {
  const [data, setData] = useState<Resposta | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/painel/onboarding", { cache: "no-store" });
      if (!res.ok) return;
      setData((await res.json()) as Resposta);
    } catch {
      // Indisponível não é erro para o usuário: o cartão simplesmente não aparece.
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const depois = async () => {
    try {
      await fetch("/api/painel/onboarding", { method: "POST" });
    } catch {
      // sem efeito: o cartão continua
    }
    await carregar();
  };

  if (!data?.available || !data.steps || data.steps.length === 0) return null;
  if (data.complete || data.snoozedUntil) return null;

  return (
    <section
      aria-labelledby="onb-titulo"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2 id="onb-titulo" className="text-base font-semibold">
        Primeiros passos
      </h2>
      <p className="text-sm text-slate-600">
        {data.done} de {data.total} concluídos
      </p>
      <div
        className="mb-3 mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label="Progresso dos primeiros passos"
        aria-valuemin={0}
        aria-valuemax={data.total ?? 0}
        aria-valuenow={data.done ?? 0}
      >
        <div
          className="h-full rounded-full bg-secondary"
          style={{
            width: `${data.total ? Math.round(((data.done ?? 0) / data.total) * 100) : 0}%`,
          }}
        />
      </div>
      <ul className="space-y-2">
        {data.steps.map((s) => {
          const href = safePanelHref(s.href);
          return (
            <li key={s.key} className="flex items-center gap-2 text-sm">
              {s.done ? (
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <Circle className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
              {s.done || !href ? (
                <span className={s.done ? "text-slate-500 line-through" : ""}>
                  {s.label}
                </span>
              ) : (
                <Link href={href} className="underline">
                  {s.label}
                </Link>
              )}
              <span className="sr-only">
                {s.done ? "(feito)" : "(pendente)"}
              </span>
            </li>
          );
        })}
      </ul>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => void depois()}
      >
        Continuar depois
      </Button>
    </section>
  );
}
