import type { ComboboxOption } from "./EntityCombobox";
import { formatCnj } from "@/lib/processos/cnj";
import { AREA_LABELS } from "@/lib/processos/labels";

export interface BasicUser {
  id: number;
  name: string;
  email: string;
  avatar?: string | null;
}

export async function fetchActiveUsers(): Promise<BasicUser[]> {
  const res = await fetch("/api/painel/usuarios/basico");
  if (!res.ok) return [];
  const data = await res.json();
  return data.users ?? [];
}

export async function fetchClientOptions(q: string): Promise<ComboboxOption[]> {
  const res = await fetch(`/api/painel/clientes?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.clients ?? []).map(
    (c: { id: number; name: string; email?: string | null }) => ({
      id: c.id,
      label: c.name,
      sublabel: c.email ?? null,
    }),
  );
}

/**
 * Busca processos por número/parte contrária/descrição/cliente. Quando
 * `clientId` é informado, restringe a esse cliente — um acordo só pode
 * vincular a um processo do mesmo cliente (regra aplicada no backend em
 * `assertRelations`), então o seletor já nasce escopado lá.
 */
export async function fetchProcessOptions(
  q: string,
  clientId?: number,
): Promise<ComboboxOption[]> {
  const params = new URLSearchParams({ excludeArchived: "1" });
  if (q) params.set("q", q);
  if (clientId) params.set("clientId", String(clientId));
  const res = await fetch(`/api/painel/processos?${params}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (
    data.processes ?? []
  ).map(
    (p: {
      id: number;
      processNumber: string;
      clientName?: string | null;
      area?: string | null;
    }) => ({
      id: p.id,
      label: formatCnj(p.processNumber),
      sublabel: [p.clientName, p.area ? AREA_LABELS[p.area] : null]
        .filter(Boolean)
        .join(" — "),
    }),
  );
}
