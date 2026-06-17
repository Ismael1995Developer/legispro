/**
 * Mapeadores puros de origem → Cliente (conversão de Agendamento/Lead).
 * Mantidos SEM acesso ao banco para serem testáveis isoladamente; o
 * `client-repository` os usa para persistir.
 */

import type { Booking, Lead, Prisma } from "@prisma/client";
import { onlyDigits } from "./cpf-cnpj";

/** Converte um Agendamento (Booking) no input de criação de Cliente. */
export function bookingToClientInput(
  booking: Booking,
): Prisma.ClientUncheckedCreateInput {
  const docDigits = onlyDigits(booking.clientCpf);
  const isPj = docDigits.length === 14;

  return {
    type: isPj ? "PJ" : "PF",
    name: booking.clientName,
    email: booking.clientEmail || null,
    phone: booking.clientPhone || null,
    whatsapp: booking.clientPhone || null,
    cpf: !isPj && docDigits ? docDigits : null,
    cnpj: isPj ? docDigits : null,
    notes: buildBookingNotes(booking),
    convertedFromBookingId: booking.id,
  };
}

/** Converte um Lead do CRM no input de criação de Cliente. */
export function leadToClientInput(
  lead: Lead,
): Prisma.ClientUncheckedCreateInput {
  return {
    type: "PF",
    name: lead.name || lead.email || `Lead ${lead.trackingCode.slice(0, 8)}`,
    email: lead.email || null,
    phone: lead.phone || null,
    whatsapp: lead.phone || null,
    notes: buildLeadNotes(lead),
    convertedFromLeadId: lead.id,
  };
}

function buildBookingNotes(booking: Booking): string {
  const parts = [
    `Convertido do agendamento #${booking.id}.`,
    booking.area ? `Área: ${booking.area}.` : null,
    booking.caseDescription ? `Caso: ${booking.caseDescription}` : null,
  ].filter(Boolean);
  return parts.join(" ");
}

function buildLeadNotes(lead: Lead): string {
  const area = lead.declaredArea || lead.inferredArea;
  const parts = [
    `Convertido do lead #${lead.id} (CRM).`,
    area ? `Área de interesse: ${area}.` : null,
    lead.situation ? `Situação: ${lead.situation}` : null,
  ].filter(Boolean);
  return parts.join(" ");
}
