"use client";

/**
 * Configurações → Aprendizado (Guia Inteligente): ativar ou desativar as
 * orientações, reiniciar o aprendizado e consultar de novo cada orientação.
 * É pessoal: cada pessoa ajusta o próprio aprendizado neste escritório.
 */

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/button";
import Switch from "@/components/ui/switch";
import {
  GUIDE_AREAS,
  currentGuides,
  type GuideArea,
} from "@/lib/aprendizado/guides";
import { useGuide } from "./GuideProvider";

export default function AprendizadoSettings() {
  const ctx = useGuide();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const areas = (Object.keys(GUIDE_AREAS) as GuideArea[])
    .map((area) => ({
      area,
      guides: currentGuides().filter((g) => g.area === area),
    }))
    .filter((group) => group.guides.length > 0);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="aprendizado-ativar"
              className="text-base font-semibold text-gray-900"
            >
              Orientações automáticas
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Mostram uma explicação curta, uma vez, na primeira vez que você
              chega a um assunto novo. Nada trava: você pode fechar e seguir. O
              ícone de ajuda continua disponível quando você quiser.
            </p>
          </div>
          <Switch
            checked={ctx.enabled}
            disabled={!ctx.ready}
            onCheckedChange={(next) => void ctx.setEnabled(next)}
            aria-labelledby="aprendizado-ativar"
          />
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-base font-semibold text-gray-900">
          Reiniciar aprendizado
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Apaga o que você já marcou como entendido e volta a mostrar as
          orientações desde o começo. Só o seu aprendizado é reiniciado.
        </p>
        <div className="mt-3">
          <Button
            variant="outline"
            disabled={!ctx.ready || busy}
            onClick={() => setConfirming(true)}
          >
            Reiniciar aprendizado
          </Button>
        </div>
      </section>

      <section aria-labelledby="aprendizado-lista" className="space-y-4">
        <div>
          <h2
            id="aprendizado-lista"
            className="text-base font-semibold text-gray-900"
          >
            Consultar orientações
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Releia qualquer orientação quando quiser.
          </p>
        </div>
        {areas.map(({ area, guides }) => (
          <div
            key={area}
            className="rounded-xl border border-gray-200 bg-white p-5"
          >
            <h3 className="text-sm font-semibold text-gray-900">
              {GUIDE_AREAS[area]}
            </h3>
            <ul className="mt-2 divide-y divide-gray-100">
              {guides.map((guide) => (
                <li key={guide.key} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm text-gray-900">
                      <span>{guide.title}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          ctx.isUnderstood(guide)
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {ctx.isUnderstood(guide) ? "Entendido" : "Não visto"}
                      </span>
                    </summary>
                    <div className="mt-2 space-y-2 text-sm text-gray-700">
                      {guide.body.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <ConfirmDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          setBusy(true);
          await ctx.reset();
          setBusy(false);
          setConfirming(false);
        }}
        title="Reiniciar aprendizado?"
        message="As orientações voltam a aparecer desde o começo, e as orientações automáticas ficam ligadas. Seus dados e permissões não mudam."
        confirmText="Reiniciar"
        variant="info"
        loading={busy}
      />
    </div>
  );
}
