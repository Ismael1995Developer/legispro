"use client";

import { AgendaEventFormModal } from "./AgendaEventFormModal";
import type { AgendaEventItem } from "@/lib/agenda/repository";

/** Popup de edição/exclusão de um evento avulso (Reunião/Perícia/Outro). */
export function EditEventModal({
  item,
  onClose,
  onSaved,
  onDeleted,
}: {
  item: AgendaEventItem;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  return (
    <AgendaEventFormModal
      mode="edit"
      eventId={item.id}
      onClose={onClose}
      onSaved={onSaved}
      onDeleted={onDeleted}
    />
  );
}
