"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  ListTodo,
  MessageCircle,
  Scale,
  StickyNote,
  Wallet,
} from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import type { ClientOverview } from "@/lib/clientes/overview";

function whatsAppHref(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return `https://wa.me/${digits.startsWith("55") ? digits : `55${digits}`}`;
}

export default function ClienteResumo({
  clienteId,
  whatsapp,
}: {
  clienteId: number;
  whatsapp: string | null;
}) {
  const [data, setData] = useState<ClientOverview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/painel/clientes/${clienteId}/resumo`, {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(null);
      });
    return () => controller.abort();
  }, [clienteId]);

  const chat = whatsAppHref(whatsapp);
  const actions = [
    {
      label: "WhatsApp",
      icon: MessageCircle,
      href: chat,
      external: true,
    },
    {
      label: "Agendar",
      icon: CalendarPlus,
      href: `/painel/agenda?clienteId=${clienteId}`,
    },
    {
      label: "Novo processo",
      icon: Scale,
      href: `/painel/processos/novo?clienteId=${clienteId}`,
    },
    {
      label: "Nova tarefa",
      icon: ListTodo,
      href: `/painel/acoes/novo?clienteId=${clienteId}`,
    },
    {
      label: "Financeiro",
      icon: Wallet,
      href: `/painel/clientes/${clienteId}?tab=financeiro`,
    },
    {
      label: "Anotação",
      icon: StickyNote,
      href: `/painel/clientes/${clienteId}/editar`,
    },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Indicator
          label="Processos ativos"
          value={text(data?.activeProcesses)}
        />
        <Indicator
          label="Honorários recebidos"
          value={data ? formatBRL(data.feesReceived) : "…"}
          tone="positive"
        />
        <Indicator
          label="Valores pendentes"
          value={data ? formatBRL(data.feesPending) : "…"}
          tone="pending"
        />
        <Indicator label="Último contato" value={data?.lastContact ?? "…"} />
        <Indicator
          label="Documentos pendentes"
          value={text(data?.pendingDocuments)}
        />
        <Indicator
          label="Próximo compromisso"
          value={data?.nextCommitment ?? "…"}
        />
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-900">
          Ações rápidas
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {actions.map((action) => (
            <QuickAction key={action.label} {...action} />
          ))}
        </div>
      </section>
    </div>
  );
}

function text(value: number | undefined): string {
  return value == null ? "…" : String(value);
}

function Indicator({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "positive" | "pending";
}) {
  const color =
    tone === "positive"
      ? "text-emerald-700"
      : tone === "pending"
        ? "text-amber-700"
        : "text-gray-900";
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

function QuickAction({
  label,
  icon: Icon,
  href,
  external,
}: {
  label: string;
  icon: typeof MessageCircle;
  href: string | null;
  external?: boolean;
}) {
  const className =
    "flex flex-col items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-4 text-sm font-medium text-gray-700 transition-colors hover:border-primary/40 hover:bg-gray-50 hover:text-primary-dark";
  if (!href) {
    return (
      <span
        className={`${className} cursor-not-allowed opacity-50 hover:border-gray-200 hover:bg-white hover:text-gray-700`}
        title="Cadastre o WhatsApp do cliente"
      >
        <Icon className="h-5 w-5 text-primary" aria-hidden />
        {label}
      </span>
    );
  }
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        <Icon className="h-5 w-5 text-primary" aria-hidden />
        {label}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      <Icon className="h-5 w-5 text-primary" aria-hidden />
      {label}
    </Link>
  );
}
