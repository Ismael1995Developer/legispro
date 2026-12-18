"use client";

import { useId, useState, type FormEvent } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { CheckCircle2, ChevronDown } from "lucide-react";
import type { LegalActionDTO } from "@/lib/acoes/types";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { dateOnlyKey, formatLongDateBR } from "@/lib/datas";
import { DueBadge, DueIcon, dueChip } from "./DueBadge";
import { dueLabel, dueStatus } from "./kanban-utils";
import { parseDueInput, postponeOptions, shortDateBR } from "./due-actions";

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

export interface DueControlProps {
  action: LegalActionDTO;
  size?: "sm" | "md";
  /** Grava o novo prazo (AAAA-MM-DD). Ausente = sem permissão de editar. */
  onChangeDue?: (action: LegalActionDTO, dateKey: string) => void;
  /** "Cumprido": a ação avança para a próxima etapa e o prazo sai do card.
   * Ausente = não há etapa seguinte (ou sem permissão). */
  onComplete?: (action: LegalActionDTO) => void;
  /** Nome da etapa para onde o "Cumprido" leva (mostrado antes do clique). */
  nextStageName?: string;
}

/**
 * Prazo do card como controle: um clique no próprio prazo (alvo grande e
 * onde o olho já está — lei de Fitts) abre só três decisões (lei de Hick):
 * cumprido (a ação avança de etapa, o card continua no quadro), prorrogar
 * com atalhos que mostram a data final, ou outra data.
 * Não abre o card nem inicia o arraste: o arraste é só pela alça.
 */
export function DueControl({
  action,
  size = "md",
  onChangeDue,
  onComplete,
  nextStageName,
}: DueControlProps) {
  const terminal = TERMINAL.includes(action.stage.key);
  if (terminal || !onChangeDue) return <DueBadge action={action} size={size} />;
  return (
    <DuePopover
      action={action}
      size={size}
      onChangeDue={onChangeDue}
      onComplete={nextStageName ? onComplete : undefined}
      nextStageName={nextStageName}
    />
  );
}

function DuePopover({
  action,
  size,
  onChangeDue,
  onComplete,
  nextStageName,
}: Required<Pick<DueControlProps, "action" | "onChangeDue">> &
  Pick<DueControlProps, "size" | "onComplete" | "nextStageName">) {
  const status = dueStatus(action.dueDate, action.isLate);
  const chip = dueChip[status];
  const text = dueLabel(action.dueDate, status);
  const currentKey = dateOnlyKey(action.dueDate);
  const options = postponeOptions(action.dueDate);
  const inputId = useId();
  const hintId = useId();
  const [custom, setCustom] = useState(currentKey ?? "");
  const [invalid, setInvalid] = useState(false);

  return (
    <Popover className="relative inline-flex shrink-0">
      {({ close }) => {
        const apply = (dateKey: string) => {
          close();
          if (dateKey !== currentKey) onChangeDue(action, dateKey);
        };
        const submit = (event: FormEvent) => {
          event.preventDefault();
          const key = parseDueInput(custom);
          if (!key) {
            setInvalid(true);
            return;
          }
          setInvalid(false);
          apply(key);
        };
        return (
          <>
            <PopoverButton
              className={`relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-[3px] font-semibold tabular-nums hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] ${
                size === "sm" ? "text-[10px]" : "text-[11px]"
              } ${chip.className}`}
              aria-label={`${chip.label}: ${text}. Abrir opções do prazo`}
            >
              <DueIcon status={status} />
              {text}
              <ChevronDown
                className="h-3 w-3 shrink-0 opacity-60"
                aria-hidden
              />
            </PopoverButton>
            <PopoverPanel
              anchor="bottom start"
              className="z-50 w-72 rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-lg [--anchor-gap:6px] focus:outline-none"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                {currentKey ? "Prazo" : "Sem prazo"}
              </p>
              <p className="mt-0.5 font-semibold text-gray-900">
                {currentKey ? formatLongDateBR(currentKey) : "Defina uma data"}
              </p>
              {currentKey && (
                <p
                  className={`text-xs ${status === "late" ? "text-rose-700" : "text-gray-600"}`}
                >
                  {text}
                </p>
              )}

              {currentKey && onComplete && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onComplete(action);
                  }}
                  className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-left text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <strong className="block text-sm font-semibold text-white">
                      Cumprido
                    </strong>
                    <span className="block text-xs text-emerald-50">
                      Avança para{" "}
                      <b className="font-semibold">{nextStageName}</b> e tira o
                      prazo do card. Dá para desfazer.
                    </span>
                  </span>
                </button>
              )}

              <p className="mt-3 text-xs font-semibold text-gray-700">
                {currentKey ? "Prorrogar" : "Prazo em"}
              </p>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {options.map((option) => (
                  <button
                    key={option.days}
                    type="button"
                    onClick={() => apply(option.dateKey)}
                    aria-label={`${currentKey ? "Prorrogar" : "Prazo"} ${option.days === 1 ? "1 dia" : `${option.days} dias`}: ${shortDateBR(option.dateKey)}${option.weekend ? ", cai em fim de semana" : ""}`}
                    className={`flex min-h-11 flex-col items-center justify-center rounded-lg border px-1 py-1 text-center hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      option.weekend ? "border-amber-300" : "border-gray-200"
                    }`}
                  >
                    <strong className="text-xs font-semibold text-gray-900">
                      +{option.days} {option.days === 1 ? "dia" : "dias"}
                    </strong>
                    <span
                      className={`text-[11px] tabular-nums ${option.weekend ? "text-amber-800" : "text-gray-600"}`}
                    >
                      {shortDateBR(option.dateKey)}
                    </span>
                    {option.weekend && (
                      <span className="text-[10px] font-medium text-amber-800">
                        fim de semana
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <p id={hintId} className="mt-1 text-[11px] text-gray-500">
                Dias corridos. Confira feriados e a contagem do prazo
                processual.
              </p>

              <form onSubmit={submit} className="mt-3" noValidate>
                <label
                  htmlFor={inputId}
                  className="text-xs font-semibold text-gray-700"
                >
                  Outra data
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    id={inputId}
                    type="date"
                    value={custom}
                    onChange={(event) => {
                      setCustom(event.target.value);
                      setInvalid(false);
                    }}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? `${hintId}-erro` : hintId}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-gray-300 px-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="submit"
                    className="min-h-11 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                  >
                    Salvar
                  </button>
                </div>
                {invalid && (
                  <p
                    id={`${hintId}-erro`}
                    role="alert"
                    className="mt-1 text-xs text-rose-700"
                  >
                    Informe uma data válida.
                  </p>
                )}
              </form>
            </PopoverPanel>
          </>
        );
      }}
    </Popover>
  );
}
