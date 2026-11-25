"use client";

import { useState, type ReactNode } from "react";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import type { ClientDTO } from "@/lib/clientes/types";

type Flag =
  | "lgpdConsent"
  | "contactByEmail"
  | "contactByWhatsapp"
  | "contactByPhone"
  | "marketingConsent"
  | "shareWithPartners";

export default function ClientePrivacidade({
  client,
  onChange,
}: {
  client: ClientDTO;
  onChange: (client: ClientDTO) => void;
}) {
  const [saving, setSaving] = useState<Flag | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(flag: Flag) {
    const next = !client[flag];
    setSaving(flag);
    setError(null);
    try {
      const response = await fetch(`/api/painel/clientes/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [flag]: next }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Não foi possível salvar.");
      }
      onChange(result.client);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível salvar.",
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">
        LGPD, preferências e autorizações deste cliente.
      </p>
      {error && (
        <p className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800">
          {error}
        </p>
      )}

      <Section
        title="LGPD"
        description="Tratamento dos dados pessoais para a prestação do serviço jurídico."
      >
        <Row
          label="Autoriza o tratamento dos dados"
          hint={stamp("Registrado em", client.lgpdConsentAt)}
          checked={client.lgpdConsent}
          disabled={saving === "lgpdConsent"}
          onToggle={() => void toggle("lgpdConsent")}
        />
      </Section>

      <Section
        title="Preferências"
        description="Canais para prazos, audiências e documentos do caso."
      >
        <Row
          label="E-mail"
          checked={client.contactByEmail}
          disabled={saving === "contactByEmail"}
          onToggle={() => void toggle("contactByEmail")}
        />
        <Row
          label="WhatsApp"
          checked={client.contactByWhatsapp}
          disabled={saving === "contactByWhatsapp"}
          onToggle={() => void toggle("contactByWhatsapp")}
        />
        <Row
          label="Telefone"
          checked={client.contactByPhone}
          disabled={saving === "contactByPhone"}
          onToggle={() => void toggle("contactByPhone")}
        />
      </Section>

      <Section
        title="Autorizações"
        description="Usos além do serviço jurídico. Ficam desligadas até o cliente aceitar."
      >
        <Row
          label="Comunicações de marketing"
          hint={stamp("Autorizado em", client.marketingConsentAt)}
          checked={client.marketingConsent}
          disabled={saving === "marketingConsent"}
          onToggle={() => void toggle("marketingConsent")}
        />
        <Row
          label="Compartilhar dados com parceiros do caso"
          hint="Correspondentes e advogados parceiros desta causa."
          checked={client.shareWithPartners}
          disabled={saving === "shareWithPartners"}
          onToggle={() => void toggle("shareWithPartners")}
        />
      </Section>
    </div>
  );
}

function stamp(prefix: string, iso: string | null): string | undefined {
  if (!iso) return undefined;
  return `${prefix} ${formatDateBR(saoPauloDateKey(new Date(iso)))}`;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      <p className="mb-3 mt-1 text-xs text-gray-500">{description}</p>
      <div className="divide-y divide-gray-100">{children}</div>
    </section>
  );
}

function Row({
  label,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium text-gray-800">{label}</span>
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
          checked ? "bg-primary" : "bg-gray-300"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
