"use client";

/**
 * Configurações → Monitoramento jurídico sem o módulo no plano. Deixa claro
 * o que JÁ funciona (consulta pública por OAB, incluída em todo plano) e o que
 * o monitoramento contratado acrescenta. Só promete o que o sistema faz hoje.
 */

import Link from "next/link";
import { CheckCircle2, Plus } from "lucide-react";
import SijForaDoPlano from "@/components/painel/publicacoes/SijForaDoPlano";

const INCLUDED = [
  "Consulta das publicações e intimações na fonte oficial pública, pelas OABs cadastradas.",
  "Resultados em Atualizações processuais, relacionados aos processos do escritório.",
];

const EXTRA = [
  "Recebimento automático duas vezes ao dia, sem precisar abrir a tela.",
  "Comunicações guardadas, com triagem (nova, vinculada, tratada) e histórico das atualizações.",
  "Vinculação automática aos processos cadastrados.",
  "Processos sigilosos: as movimentações aparecem; o conteúdo continua restrito à consulta no tribunal.",
  "Regras de automação por fluxo: observar, sugerir ou movimentar ações, com auditoria e opção de desfazer.",
];

export default function ForaDoPlanoMonitoramento() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <section
          aria-labelledby="incluido-titulo"
          className="rounded-xl border border-emerald-200 bg-white p-4"
        >
          <h2
            id="incluido-titulo"
            className="flex items-center gap-2 text-sm font-bold text-gray-900"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden />
            Já incluído no seu plano
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden className="text-emerald-700">
                  •
                </span>
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Link
              href="/painel/atualizacoes"
              className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
            >
              Abrir Atualizações processuais
            </Link>
            <Link
              href="/painel/configuracoes/publicacoes"
              className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
            >
              OABs e publicações judiciais
            </Link>
          </div>
        </section>
        <section
          aria-labelledby="extra-titulo"
          className="rounded-xl border border-gray-200 bg-white p-4"
        >
          <h2
            id="extra-titulo"
            className="flex items-center gap-2 text-sm font-bold text-gray-900"
          >
            <Plus className="h-4 w-4 text-primary" aria-hidden />
            Com o monitoramento jurídico
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
            {EXTRA.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden className="text-primary">
                  •
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {/* Configurações é área só de ADMIN: ele pode contratar. */}
      <div className="overflow-hidden rounded-xl border border-amber-100">
        <SijForaDoPlano podeContratar />
      </div>
    </div>
  );
}
