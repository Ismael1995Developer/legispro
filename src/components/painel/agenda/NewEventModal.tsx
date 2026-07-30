"use client";

import { AgendaEventFormModal } from "./AgendaEventFormModal";

/**
 * Popup para criar um evento avulso (Reunião/Perícia/Outro). Persiste no
 * sistema e sincroniza com o Google Agenda de forma best-effort.
 */
export function NewEventModal({
  defaultDate,
  onClose,
  onCreated,
}: {
  defaultDate: string; // YYYY-MM-DD
  onClose: () => void;
  onCreated: () => void;
}) {
  return (
    <AgendaEventFormModal
      mode="create"
      defaultDate={defaultDate}
      onClose={onClose}
      onSaved={onCreated}
    />
  );
}
