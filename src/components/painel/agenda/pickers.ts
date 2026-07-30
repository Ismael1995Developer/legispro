import type { ComboboxOption } from "./EntityCombobox";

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

export async function fetchProcessOptions(
  q: string,
): Promise<ComboboxOption[]> {
  const res = await fetch(`/api/painel/processos?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.processes ?? []).map(
    (p: { id: number; processNumber: string; clientName?: string | null }) => ({
      id: p.id,
      label: p.processNumber,
      sublabel: p.clientName ?? null,
    }),
  );
}
