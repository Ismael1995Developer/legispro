"use client";

/**
 * Configurações → Etapas das ações.
 * Uma lista por fluxo, na mesma ordem das colunas do quadro. Fluxo novo
 * aparece aqui assim que existe: a tela lê os pipelines, não uma lista fixa.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
} from "lucide-react";
import { notifyDataChanged, onDataChanged } from "@/lib/painel-events";
import { ACTION_STAGE_COLORS } from "@/lib/acoes/constants";
import type {
  LegalActionPipelineDTO,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import { PIPELINE_KIND_LABELS, type PipelineKind } from "@/lib/acoes/pipelines";
import { AREA_LABELS } from "@/lib/processos/labels";
import { stageColorClasses } from "./stage-colors";

function byOrder(a: LegalActionStageDTO, b: LegalActionStageDTO) {
  return a.sortOrder - b.sortOrder || a.id - b.id;
}

function flowLabel(pipeline: LegalActionPipelineDTO): string {
  const area = pipeline.area
    ? (AREA_LABELS[pipeline.area] ?? pipeline.area)
    : "Geral";
  const kind =
    PIPELINE_KIND_LABELS[pipeline.kind as PipelineKind] ?? pipeline.kind;
  const bits = [pipeline.name, area, kind];
  if (!pipeline.active) bits.push("arquivado");
  return bits.join(" · ");
}

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return typeof body?.error === "string" ? body.error : fallback;
}

export default function StageSettings() {
  const [pipelines, setPipelines] = useState<LegalActionPipelineDTO[] | null>(
    null,
  );
  const [stages, setStages] = useState<LegalActionStageDTO[] | null>(null);
  const [pipelineId, setPipelineId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const load = useCallback(() => {
    Promise.all([
      fetch("/api/painel/acoes/pipelines?all=1", { cache: "no-store" }).then(
        (response) => (response.ok ? response.json() : null),
      ),
      fetch("/api/painel/acoes/etapas?withCounts=1", {
        cache: "no-store",
      }).then((response) => (response.ok ? response.json() : null)),
    ])
      .then(([flows, board]) => {
        setPipelines(flows?.pipelines ?? []);
        setStages(board?.stages ?? []);
      })
      .catch(() => {
        setPipelines([]);
        setStages([]);
      });
  }, []);

  useEffect(() => {
    load();
    const refresh = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", refresh);
    const stop = onDataChanged(refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      stop();
    };
  }, [load]);

  useEffect(() => {
    if (!pipelines?.length) return;
    setPipelineId((current) =>
      current != null && pipelines.some((item) => item.id === current)
        ? current
        : (pipelines.find((item) => item.active)?.id ?? pipelines[0].id),
    );
  }, [pipelines]);

  const ordered = useMemo(() => {
    if (!pipelines) return [];
    return [...pipelines].sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt");
    });
  }, [pipelines]);

  const selected = ordered.find((item) => item.id === pipelineId) ?? null;
  const ofFlow = useMemo(
    () =>
      (stages ?? [])
        .filter((stage) => stage.pipelineId === pipelineId)
        .sort(byOrder),
    [stages, pipelineId],
  );
  const visible = ofFlow.filter((stage) => stage.active);
  const hidden = ofFlow.filter((stage) => !stage.active);

  async function save(
    stage: LegalActionStageDTO,
    patch: Partial<LegalActionStageDTO>,
  ) {
    setError(null);
    const response = await fetch(`/api/painel/acoes/etapas/${stage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      setError(await readError(response, "Não foi possível salvar a etapa."));
      setResetKey((current) => current + 1);
    } else {
      notifyDataChanged("acoes:etapa");
    }
    load();
  }

  async function move(stage: LegalActionStageDTO, delta: -1 | 1) {
    const from = visible.findIndex((item) => item.id === stage.id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= visible.length || pipelineId == null)
      return;
    const next = [...visible];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setError(null);
    setBusy(true);
    const response = await fetch("/api/painel/acoes/etapas/ordem", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pipelineId,
        stageIds: next.map((row) => row.id),
      }),
    });
    setBusy(false);
    if (!response.ok) {
      setError(await readError(response, "Não foi possível reordenar."));
    } else {
      notifyDataChanged("acoes:etapa");
    }
    load();
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const label = name.trim();
    if (!label || pipelineId == null) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/painel/acoes/etapas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: label,
        pipelineId,
        color: "gray",
        position: visible.length,
      }),
    });
    setBusy(false);
    if (!response.ok) {
      setError(await readError(response, "Não foi possível criar a etapa."));
      return;
    }
    setName("");
    notifyDataChanged("acoes:etapa");
    load();
  }

  if (pipelines === null || stages === null) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando etapas…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-700">
          Cada fluxo do quadro de Ações tem as próprias colunas. Um nome
          repetido é a coluna daquele fluxo. O que você mudar aqui entra no
          quadro, e um fluxo novo aparece nesta lista.
        </p>
        <label className="mt-4 block text-sm font-medium text-gray-800">
          Fluxo
          <select
            value={pipelineId ?? ""}
            onChange={(event) => {
              setPipelineId(Number(event.target.value));
              setName("");
              setError(null);
            }}
            className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            {ordered.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {flowLabel(pipeline)}
                {pipeline.isDefaultForArea ? " · padrão" : ""}
              </option>
            ))}
          </select>
        </label>
        {selected ? (
          <p className="mt-2 text-xs text-gray-500">
            {visible.length}{" "}
            {visible.length === 1 ? "coluna no quadro" : "colunas no quadro"}
            {hidden.length > 0 ? ` · ${hidden.length} fora do quadro` : ""}
          </p>
        ) : (
          <p className="mt-2 text-xs text-gray-500">
            Nenhum fluxo ainda. Crie um em Fluxos por área.
          </p>
        )}
      </section>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800"
        >
          {error}
        </p>
      ) : null}

      {selected ? (
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">
            Colunas de {selected.name}
          </h2>
          <ol className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-hidden>
            {visible.map((stage) => (
              <li
                key={stage.id}
                title={stage.name}
                className={`h-1.5 min-w-6 flex-1 rounded-full ${stageColorClasses(stage.color).dot}`}
              />
            ))}
          </ol>

          {visible.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">
              Este fluxo não tem colunas no quadro.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-gray-100">
              {visible.map((stage, index) => (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  resetKey={resetKey}
                  first={index === 0}
                  last={index === visible.length - 1}
                  busy={busy}
                  onSave={save}
                  onMove={move}
                />
              ))}
            </ul>
          )}

          {hidden.length > 0 ? (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Fora do quadro
              </h3>
              <ul className="mt-1 divide-y divide-gray-100">
                {hidden.map((stage) => (
                  <StageRow
                    key={stage.id}
                    stage={stage}
                    resetKey={resetKey}
                    first
                    last
                    busy={busy}
                    onSave={save}
                    onMove={move}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {selected.active ? (
            <form onSubmit={add} className="mt-4 flex gap-2">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={`Nova coluna em ${selected.name}`}
                aria-label="Nome da nova etapa"
                className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy || name.trim().length < 2}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Adicionar
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-gray-500">
              Fluxo arquivado. As colunas continuam aqui; para usá-las no
              quadro, reative o fluxo em Fluxos por área.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}

function StageRow({
  stage,
  resetKey,
  first,
  last,
  busy,
  onSave,
  onMove,
}: {
  stage: LegalActionStageDTO;
  resetKey: number;
  first: boolean;
  last: boolean;
  busy: boolean;
  onSave: (
    stage: LegalActionStageDTO,
    patch: Partial<LegalActionStageDTO>,
  ) => void;
  onMove: (stage: LegalActionStageDTO, delta: -1 | 1) => void;
}) {
  const color = stageColorClasses(stage.color);
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`}
        title={color.label}
      />
      <input
        key={`${stage.id}-${stage.name}-${resetKey}`}
        defaultValue={stage.name}
        aria-label={`Nome da etapa ${stage.name}`}
        onBlur={(event) => {
          const next = event.target.value.trim();
          if (next && next !== stage.name) onSave(stage, { name: next });
        }}
        className={`min-w-[10rem] flex-1 rounded-lg border border-gray-200 px-2 py-1.5 text-sm ${
          stage.active ? "text-gray-900" : "text-gray-400 line-through"
        }`}
      />
      <select
        id={`cor-${stage.id}`}
        value={stage.color}
        aria-label={`Cor de ${stage.name}`}
        onChange={(event) => onSave(stage, { color: event.target.value })}
        className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-700"
      >
        {!(ACTION_STAGE_COLORS as readonly string[]).includes(stage.color) ? (
          <option value={stage.color}>{color.label}</option>
        ) : null}
        {ACTION_STAGE_COLORS.map((tone) => (
          <option key={tone} value={tone}>
            {stageColorClasses(tone).label}
          </option>
        ))}
      </select>
      <span className="w-16 shrink-0 text-right text-xs text-gray-500">
        {stage.actionCount ?? 0}{" "}
        {(stage.actionCount ?? 0) === 1 ? "ação" : "ações"}
      </span>
      {stage.protected ? (
        <Lock
          className="h-4 w-4 shrink-0 text-gray-400"
          aria-label="Etapa do sistema: pode renomear, recolorir e mudar de lugar"
        />
      ) : (
        <button
          type="button"
          onClick={() => onSave(stage, { active: !stage.active })}
          className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          title={stage.active ? "Tirar do quadro" : "Voltar ao quadro"}
          aria-label={
            stage.active
              ? `Tirar ${stage.name} do quadro`
              : `Voltar ${stage.name} ao quadro`
          }
        >
          {stage.active ? (
            <Eye className="h-4 w-4" />
          ) : (
            <EyeOff className="h-4 w-4" />
          )}
        </button>
      )}
      {stage.active ? (
        <span className="inline-flex">
          <button
            type="button"
            disabled={busy || first}
            onClick={() => onMove(stage, -1)}
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
            aria-label={`Subir ${stage.name}`}
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={busy || last}
            onClick={() => onMove(stage, 1)}
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
            aria-label={`Descer ${stage.name}`}
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        </span>
      ) : null}
    </li>
  );
}
