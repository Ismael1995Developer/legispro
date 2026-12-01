"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AVISO_MONITORAMENTO_DIAS,
  MONITORAMENTO_AVISO_KEY,
  ONBOARDING_ADIADO_EVENT,
  ONBOARDING_ADIADO_KEY,
  REABRIR_ONBOARDING_EVENT,
  chaveAdiamento,
  estaAdiado,
  marcarAdiado,
  precisaConfigurarMonitoramento,
} from "@/lib/onboarding/adiamento";
import { useEscopoAdiamento } from "./EscopoAdiamento";

type Aviso = "configuracao" | "monitoramento" | null;

export const CONFIGURAR_MONITORAMENTO_HREF =
  "/painel/configuracoes/publicacoes";

/**
 * Etapa 2 (C) — orientação discreta no painel inicial, nunca um pop-up:
 * - configuração inicial adiada → "Continuar configuração" (reabre o passo a
 *   passo onde o Admin quiser);
 * - monitoramento jurídico contratado e nenhuma OAB nele → "Configurar
 *   monitoramento". "Agora não" esconde por alguns dias.
 * Não bloqueia nada; quem não é Admin não vê (as rotas respondem 403/sem
 * pendência). Só lê o plano: não muda limite, entitlement nem cobrança.
 */
export default function MonitoramentoPendenteAviso() {
  const [aviso, setAviso] = useState<Aviso>(null);
  const escopo = useEscopoAdiamento();
  const chaveConfiguracao = chaveAdiamento(ONBOARDING_ADIADO_KEY, escopo);
  const chaveAviso = chaveAdiamento(MONITORAMENTO_AVISO_KEY, escopo);

  const avaliar = useCallback(async () => {
    try {
      const setup = await fetch("/api/painel/config/escritorio", {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null));
      if (setup?.pending) {
        // Pendente e ainda não adiado: o próprio passo a passo está aberto.
        setAviso(estaAdiado(chaveConfiguracao) ? "configuracao" : null);
        return;
      }
      if (estaAdiado(chaveAviso, { dias: AVISO_MONITORAMENTO_DIAS })) {
        setAviso(null);
        return;
      }
      const view = await fetch("/api/painel/monitoramento/onboarding", {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null));
      setAviso(
        precisaConfigurarMonitoramento(view?.commercial)
          ? "monitoramento"
          : null,
      );
    } catch {
      setAviso(null);
    }
  }, [chaveAviso, chaveConfiguracao]);

  useEffect(() => {
    void avaliar();
    const refresh = () => void avaliar();
    window.addEventListener(ONBOARDING_ADIADO_EVENT, refresh);
    window.addEventListener("legispro-office-setup", refresh);
    return () => {
      window.removeEventListener(ONBOARDING_ADIADO_EVENT, refresh);
      window.removeEventListener("legispro-office-setup", refresh);
    };
  }, [avaliar]);

  if (!aviso) return null;

  const isConfig = aviso === "configuracao";
  const Icon = isConfig ? ClipboardList : Scale;

  return (
    <section
      aria-labelledby="aviso-pendente-titulo"
      className="flex flex-wrap items-start gap-3 rounded-xl border border-gray-200 border-l-4 border-l-secondary bg-white px-4 py-3 shadow-sm"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary"
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h2
          id="aviso-pendente-titulo"
          className="text-sm font-semibold text-gray-900"
        >
          {isConfig
            ? "Configuração inicial do escritório pendente"
            : "Seu monitoramento jurídico está pronto para configurar"}
        </h2>
        <p className="text-sm text-gray-700">
          {isConfig
            ? "Faltam áreas de atuação, formas de pagamento e a OAB. Leva poucos minutos e dá para parar no meio."
            : "O plano inclui o monitoramento, mas nenhuma OAB está sendo acompanhada. Cadastre a OAB para começar a receber as comunicações."}
        </p>
      </div>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        {isConfig ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setAviso(null);
              window.dispatchEvent(new Event(REABRIR_ONBOARDING_EVENT));
            }}
          >
            Continuar configuração
          </Button>
        ) : (
          <>
            <Button asChild size="sm">
              <Link href={CONFIGURAR_MONITORAMENTO_HREF}>
                Configurar monitoramento
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                marcarAdiado(chaveAviso);
                setAviso(null);
              }}
            >
              Agora não
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
