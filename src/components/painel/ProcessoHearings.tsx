"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  Loader2,
  MapPin,
  User as UserIcon,
} from "lucide-react";
import {
  HEARING_STATUS_LABELS,
  HEARING_STATUS_CLASS,
} from "@/lib/processos/labels";
import {
  HEARING_TYPES,
  HEARING_STATUSES,
  type HearingDTO,
} from "@/lib/processos/types";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatDateBR } from "@/lib/datas";
import { notifyDataChanged } from "@/lib/painel-events";
import { readHearingPrefill } from "@/lib/publicacoes/hearing-candidate-link";
import type { HearingCandidateDTO } from "@/lib/publicacoes/hearing-candidates";

type HearingType = (typeof HEARING_TYPES)[number];

const isHearingType = (value: string | null): value is HearingType =>
  !!value && (HEARING_TYPES as readonly string[]).includes(value);

/** Comunicação que sugeriu a audiência do formulário (gravada como origem). */
interface FormSource {
  publicationId: number;
  candidate: HearingCandidateDTO | null;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export default function ProcessoHearings({
  processId,
  initial,
}: {
  processId: number;
  initial: HearingDTO[];
}) {
  const [items, setItems] = useState<HearingDTO[]>(initial);
  const [lawyers, setLawyers] = useState<{ id: number; name: string }[]>([]);
  const [adding, setAdding] = useState(false);
  const [hearingDay, setHearingDay] = useState("");
  const [hearingTime, setHearingTime] = useState("");
  const [type, setType] = useState<HearingType>("Conciliação");
  const [location, setLocation] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<FormSource | null>(null);
  // Audiências indicadas nas comunicações do processo, ainda não registradas.
  const [candidates, setCandidates] = useState<HearingCandidateDTO[]>([]);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setLawyers(d.users))
      .catch(() => {});
  }, []);

  // "Registrar audiência" / "Conferir e registrar" (caixa, Dashboard,
  // Agenda): ?novaAudiencia=YYYY-MM-DD[&hora=HH:mm][&tipo=…][&publicacao=id]
  // abre o formulário já preenchido. Nada é gravado sem a pessoa salvar.
  useEffect(() => {
    let active = true;
    const prefill = readHearingPrefill(window.location.search);
    if (prefill) {
      setAdding(true);
      setHearingDay(prefill.date);
      setHearingTime(prefill.time);
      if (isHearingType(prefill.type)) setType(prefill.type);
      if (prefill.publicationId) {
        setSource({ publicationId: prefill.publicationId, candidate: null });
      }
      // Recarregar a página não reabre o formulário.
      const url = new URL(window.location.href);
      for (const key of ["novaAudiencia", "hora", "tipo", "publicacao"]) {
        url.searchParams.delete(key);
      }
      window.history.replaceState(window.history.state, "", url.toString());
      document
        .getElementById("audiencias")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    fetch(`/api/painel/publicacoes/audiencias?processId=${processId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items: HearingCandidateDTO[] } | null) => {
        if (!active || !d) return;
        setCandidates(d.items);
        // O trecho e a fonte aparecem também quando o link veio de fora.
        setSource((current) =>
          current
            ? {
                ...current,
                candidate:
                  d.items.find(
                    (c) => c.publicationId === current.publicationId,
                  ) ?? null,
              }
            : current,
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [processId]);

  const resetForm = () => {
    setHearingDay("");
    setHearingTime("");
    setType("Conciliação");
    setLocation("");
    setResponsibleId("");
    setSource(null);
  };

  const startFromCandidate = (candidate: HearingCandidateDTO) => {
    resetForm();
    setHearingDay(candidate.date);
    setHearingTime(candidate.time ?? "");
    if (isHearingType(candidate.type)) setType(candidate.type);
    setSource({ publicationId: candidate.publicationId, candidate });
    setAdding(true);
  };

  const add = async () => {
    if (!hearingDay || !hearingTime) return;
    const date = `${hearingDay}T${hearingTime}`;
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/processos/${processId}/audiencias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          type,
          location: location.trim() || undefined,
          responsibleId: responsibleId || undefined,
          sourcePublicationId: source?.publicationId,
        }),
      });
      if (res.ok) {
        const { hearing } = await res.json();
        setItems((p) => [hearing, ...p]);
        // A sugestão confirmada (e qualquer outra do mesmo dia) sai da lista.
        setCandidates((list) =>
          list.filter(
            (c) =>
              c.publicationId !== source?.publicationId &&
              c.date !== hearingDay,
          ),
        );
        resetForm();
        setAdding(false);
        notifyDataChanged("audiencia");
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Não foi possível adicionar a audiência.");
      }
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (h: HearingDTO, status: string) => {
    const res = await fetch(
      `/api/painel/processos/${processId}/audiencias/${h.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    if (res.ok) {
      const { hearing } = await res.json();
      setItems((p) => p.map((x) => (x.id === h.id ? hearing : x)));
    }
  };

  const remove = async (h: HearingDTO) => {
    if (!confirm("Excluir esta audiência?")) return;
    const res = await fetch(
      `/api/painel/processos/${processId}/audiencias/${h.id}`,
      { method: "DELETE" },
    );
    if (res.ok) setItems((p) => p.filter((x) => x.id !== h.id));
  };

  const inputCls = "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm";

  return (
    <div
      id="audiencias"
      className="bg-white rounded-xl border border-gray-200 p-4 scroll-mt-20"
    >
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Audiências</h2>
        <button
          onClick={() => {
            if (adding) setSource(null);
            setAdding((a) => !a);
          }}
          className="inline-flex items-center gap-1 text-sm text-primary-dark hover:underline"
        >
          <Plus className="w-4 h-4" /> Adicionar
        </button>
      </div>

      {adding && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
          {source && (
            <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              <p className="font-medium">
                Sugerida pelo texto de uma comunicação — confira data, hora e
                tipo antes de salvar.
              </p>
              {source.candidate && (
                <CandidateSource candidate={source.candidate} />
              )}
              <button
                type="button"
                onClick={() => setSource(null)}
                className="mt-1 text-amber-800 underline"
              >
                Registrar sem vincular à comunicação
              </button>
            </div>
          )}
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Data e hora
            </label>
            <div className="grid grid-cols-2 gap-2">
              <BrDateInput
                aria-label="Data da audiência"
                value={hearingDay}
                onChange={setHearingDay}
                className={inputCls}
                withCalendar
              />
              <input
                type="time"
                aria-label="Hora da audiência"
                value={hearingTime}
                onChange={(e) => setHearingTime(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Tipo</label>
            <Select
              value={type}
              onChange={(e) =>
                setType(e.target.value as (typeof HEARING_TYPES)[number])
              }
              placeholder=""
            >
              {HEARING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Local</label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Responsável
            </label>
            <Select
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
              placeholder="—"
            >
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <button
              onClick={add}
              disabled={busy || !hearingDay || !hearingTime}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar
            </button>
          </div>
        </div>
      )}

      {candidates.length > 0 && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
          <p className="mb-2 text-xs font-semibold text-amber-900">
            A confirmar — indicadas nas comunicações
          </p>
          <ul className="space-y-2">
            {candidates.map((c) => (
              <li
                key={c.publicationId}
                className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 text-xs text-gray-700">
                  <p className="text-sm text-gray-800">
                    {formatDateBR(c.date)}
                    {c.time ? ` às ${c.time}` : " (hora não informada)"}
                    {c.type ? ` · ${c.type}` : ""}
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      Aguardando confirmação
                    </span>
                  </p>
                  <CandidateSource candidate={c} />
                  {c.otherScheduledAt && (
                    <p className="mt-1 inline-flex items-center gap-1 text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      Há outra audiência agendada em{" "}
                      {formatDateTime(c.otherScheduledAt)}. Se for redesignação,
                      atualize a anterior.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => startFromCandidate(c)}
                  className="shrink-0 self-start text-xs font-medium text-primary-dark hover:underline"
                >
                  Conferir e registrar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhuma audiência cadastrada.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-800">
                  {formatDateTime(h.date)} · {h.type}
                  {h.sourcePublicationId && (
                    <span
                      className="ml-2 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600"
                      title="Registrada a partir de uma comunicação do monitoramento"
                    >
                      <FileText className="h-3 w-3" /> Da comunicação
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-400 flex flex-wrap items-center gap-x-3">
                  {h.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {h.location}
                    </span>
                  )}
                  {h.responsibleName && (
                    <span className="inline-flex items-center gap-1">
                      <UserIcon className="w-3 h-3" />
                      {h.responsibleName}
                    </span>
                  )}
                </p>
              </div>
              <select
                value={h.status}
                onChange={(e) => changeStatus(h, e.target.value)}
                className={`text-xs font-medium rounded-full px-2 py-1 border-0 cursor-pointer ${HEARING_STATUS_CLASS[h.status] || "bg-gray-100 text-gray-600"}`}
              >
                {HEARING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {HEARING_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                onClick={() => remove(h)}
                title="Excluir"
                className="text-gray-400 hover:text-primary shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Fonte e trecho de uma audiência sugerida pelo texto. */
function CandidateSource({ candidate }: { candidate: HearingCandidateDTO }) {
  const origin = [
    `Comunicação de ${formatDateBR(candidate.source.availableAt)}`,
    candidate.source.tribunal,
    candidate.source.orgao,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="mt-1 space-y-0.5">
      <p className="text-gray-500">
        {origin}
        {candidate.source.link && (
          <a
            href={candidate.source.link}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 inline-flex items-center gap-0.5 text-primary-dark hover:underline"
          >
            <ExternalLink className="h-3 w-3" /> tribunal
          </a>
        )}
      </p>
      <p className="italic text-gray-600">“{candidate.evidence}”</p>
    </div>
  );
}
