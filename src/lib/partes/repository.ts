/**
 * Partes contrárias (réus) reutilizáveis — registro único de PF/PJ vinculável
 * a vários processos. Cadastra uma vez (nome/razão social + CPF/CNPJ) e
 * reaproveita em outros cadastros.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { AdverseParty } from "@prisma/client";

export interface AdversePartyDTO {
  id: number;
  type: string;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
}

const optStr = (max = 255) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const createAdversePartySchema = z.object({
  type: z.enum(["PF", "PJ"]).default("PJ"),
  name: z.string().trim().min(2, "Informe o nome/razão social").max(255),
  document: z.preprocess(
    (v) =>
      typeof v === "string" ? v.replace(/\D/g, "") || undefined : undefined,
    z.string().max(20).optional(),
  ),
  email: optStr(120),
  phone: optStr(40),
  address: optStr(255),
  notes: optStr(1000),
});

export type AdversePartyCreateInput = z.infer<typeof createAdversePartySchema>;

function toDTO(p: AdverseParty): AdversePartyDTO {
  return {
    id: p.id,
    type: p.type,
    name: p.name,
    document: p.document,
    email: p.email,
    phone: p.phone,
    address: p.address,
    notes: p.notes,
  };
}

/** Busca partes por nome ou documento (para o combobox) — só deste tenant. */
export async function listAdverseParties(
  tenantId: string,
  q?: string,
): Promise<AdversePartyDTO[]> {
  const term = q?.trim();
  const rows = await prisma.adverseParty.findMany({
    where: {
      tenantId,
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { document: { contains: term.replace(/\D/g, "") } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 20,
  });
  return rows.map(toDTO);
}

export async function createAdverseParty(
  input: AdversePartyCreateInput,
  tenantId: string,
): Promise<AdversePartyDTO> {
  const created = await prisma.adverseParty.create({
    data: {
      tenantId,
      type: input.type,
      name: input.name,
      document: input.document ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
    },
  });
  return toDTO(created);
}
