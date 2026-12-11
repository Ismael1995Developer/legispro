"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2 } from "lucide-react";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import type { FinanceUiPermissions } from "@/lib/financeiro/recurrence/presentation";
import {
  TAX_MODE_LABELS,
  TAX_REGIME_LABELS,
} from "@/lib/tributario/validation";
import {
  assessmentShown,
  emptyProfileForm,
  formatRate,
  monthLabel,
  priorRevenueMonths,
  profilePayload,
  type AssessmentView,
  type PreviewView,
  type ProfileFormState,
  type TaxProfileView,
  type TransitionCandidateView,
} from "./impostos-client";

const inputClass =
  "min-h-11 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const primaryBtn =
  "inline-flex min-h-11 items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50";
const secondaryBtn =
  "inline-flex min-h-11 items-center gap-1 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";

const COLLECTION_LABELS: Record<string, string> = {
  dentro: "Dentro do DAS",
  fora: "Por fora do DAS",
  a_confirmar: "A confirmar com o contador",
};
const SOURCE_LABELS: Record<string, string> = {
  apurado: "apurado",
  estimado: "estimado",
  nenhum: "sem valor",
};

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data: data as Record<string, unknown> };
}

const errorOf = (data: Record<string, unknown>, fallback: string) =>
  typeof data.error === "string" ? data.error : fallback;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p className="text-lg font-bold text-gray-900">{value}</p>
    </div>
  );
}

function Feedback({ error, ok }: { error: string | null; ok: string | null }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  if (ok)
    return (
      <p role="status" className="text-sm text-emerald-700">
        {ok}
      </p>
    );
  return null;
}

export default function ImpostosPanel({
  permissions,
}: {
  permissions: FinanceUiPermissions;
}) {
  const today = saoPauloDateKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const year = month.slice(0, 4);
  const [profiles, setProfiles] = useState<TaxProfileView[] | null>(null);
  const [assessments, setAssessments] = useState<AssessmentView[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProfiles = useCallback(() => {
    fetch("/api/painel/financeiro/impostos/perfil")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => setProfiles(d.profiles))
      .catch(() =>
        setLoadError("Não foi possível carregar o perfil tributário."),
      );
  }, []);
  const loadYear = useCallback(() => {
    fetch(`/api/painel/financeiro/impostos?ano=${year}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => setAssessments(d.assessments))
      .catch(() =>
        setLoadError("Não foi possível carregar as apurações do ano."),
      );
  }, [year]);

  useEffect(loadProfiles, [loadProfiles]);
  useEffect(loadYear, [loadYear]);

  const current = profiles?.find((p) => !p.validTo) ?? null;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/painel/financeiro"
            className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Financeiro
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Impostos</h1>
          <p className="text-sm text-gray-600">
            Reserva, estimativa pelo Anexo IV ou valor do contador. A estimativa
            é apoio: quem apura é o contador.
          </p>
        </div>
        <label className="w-44">
          <span className="mb-1 block text-xs text-gray-500">Mês</span>
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className={inputClass}
          />
        </label>
      </header>

      {loadError && (
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
      )}

      <ProfileCard
        profiles={profiles}
        current={current}
        canEdit={permissions.canEdit}
        onSaved={() => {
          loadProfiles();
          loadYear();
        }}
      />
      <MonthCard
        key={month}
        month={month}
        permissions={permissions}
        onChanged={loadYear}
      />
      <YearCard year={year} assessments={assessments} onPick={setMonth} />
      <TransitionCard canEdit={permissions.canEdit} />
    </div>
  );
}

function ProfileCard({
  profiles,
  current,
  canEdit,
  onSaved,
}: {
  profiles: TaxProfileView[] | null;
  current: TaxProfileView | null;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ProfileFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const set = <K extends keyof ProfileFormState>(
    key: K,
    value: ProfileFormState[K],
  ) => setForm((f) => (f ? { ...f, [key]: value } : f));

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(
      "/api/painel/financeiro/impostos/perfil",
      "POST",
      profilePayload(form),
    );
    setBusy(false);
    if (!res.ok)
      return setError(errorOf(data, "Não foi possível salvar o perfil."));
    setForm(null);
    setOk("Perfil salvo. O anterior foi encerrado na véspera.");
    onSaved();
  }

  if (profiles === null)
    return (
      <Card title="Perfil tributário">
        <Loader2
          className="h-5 w-5 animate-spin text-gray-400"
          aria-label="Carregando"
        />
      </Card>
    );

  return (
    <Card title="Perfil tributário">
      {current ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-gray-500">Regime</dt>
            <dd>
              {TAX_REGIME_LABELS[
                current.regime as keyof typeof TAX_REGIME_LABELS
              ] ?? current.regime}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Modo</dt>
            <dd>
              {TAX_MODE_LABELS[current.mode as keyof typeof TAX_MODE_LABELS] ??
                current.mode}
              {current.mode === "reserva_percentual" &&
              current.reservePercent != null
                ? ` (${current.reservePercent.toLocaleString("pt-BR")}%)`
                : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Vigente desde</dt>
            <dd>{formatDateBR(current.validFrom)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">IBS/CBS</dt>
            <dd>
              {COLLECTION_LABELS[current.ibsCbsCollection] ??
                current.ibsCbsCollection}
              {current.ibsCbsRatePercent != null
                ? ` — ${current.ibsCbsRatePercent.toLocaleString("pt-BR")}%`
                : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Art. 127 (−30% IBS/CBS)</dt>
            <dd>
              {current.art127Eligible ? "Confirmado pelo contador" : "Não"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Início das atividades</dt>
            <dd>
              {current.openedAt
                ? formatDateBR(current.openedAt)
                : "Não informado"}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-gray-600">
          Nenhum perfil cadastrado. Sem perfil não há reserva nem estimativa.
        </p>
      )}

      {canEdit && !form && (
        <button
          type="button"
          className={secondaryBtn}
          onClick={() =>
            setForm(
              emptyProfileForm(`${saoPauloDateKey().slice(0, 7)}-01`, current),
            )
          }
        >
          {current ? "Trocar regime ou modo" : "Cadastrar perfil"}
        </button>
      )}

      {form && (
        <div className="space-y-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className="mb-1 block text-xs text-gray-500">Regime</span>
              <Select
                value={form.regime}
                onChange={(e) => set("regime", e.target.value)}
                placeholder=""
              >
                {Object.entries(TAX_REGIME_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              <span className="mb-1 block text-xs text-gray-500">Modo</span>
              <Select
                value={form.mode}
                onChange={(e) => set("mode", e.target.value)}
                placeholder=""
              >
                {Object.entries(TAX_MODE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              <span className="mb-1 block text-xs text-gray-500">
                Vigente a partir de
              </span>
              <BrDateInput
                value={form.validFrom}
                onChange={(v) => set("validFrom", v)}
                className={inputClass}
              />
            </label>
            {form.mode === "reserva_percentual" && (
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Reserva (% da receita)
                </span>
                <input
                  inputMode="decimal"
                  value={form.reservePercent}
                  onChange={(e) => set("reservePercent", e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
            <label>
              <span className="mb-1 block text-xs text-gray-500">
                Início das atividades
              </span>
              <BrDateInput
                value={form.openedAt}
                onChange={(v) => set("openedAt", v)}
                className={inputClass}
              />
            </label>
            <label>
              <span className="mb-1 block text-xs text-gray-500">IBS/CBS</span>
              <Select
                value={form.ibsCbsCollection}
                onChange={(e) => set("ibsCbsCollection", e.target.value)}
                placeholder=""
              >
                {Object.entries(COLLECTION_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </label>
            {form.ibsCbsCollection === "fora" && (
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Alíquota IBS+CBS do contador (%)
                </span>
                <input
                  inputMode="decimal"
                  value={form.ibsCbsRatePercent}
                  onChange={(e) => set("ibsCbsRatePercent", e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
          </div>

          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={form.art127Eligible}
              onChange={(e) => set("art127Eligible", e.target.checked)}
            />
            Contador confirmou a redução de 30% do art. 127 (só IBS/CBS, nunca o
            DAS)
          </label>
          {form.art127Eligible && (
            <div className="grid gap-3 sm:grid-cols-3">
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Confirmado em
                </span>
                <BrDateInput
                  value={form.art127ConfirmedAt}
                  onChange={(v) => set("art127ConfirmedAt", v)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Redução a partir de
                </span>
                <BrDateInput
                  value={form.art127ValidFrom}
                  onChange={(v) => set("art127ValidFrom", v)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Redução até
                </span>
                <BrDateInput
                  value={form.art127ValidTo}
                  onChange={(v) => set("art127ValidTo", v)}
                  className={inputClass}
                />
              </label>
            </div>
          )}

          {form.mode === "estimativa" && (
            <fieldset className="space-y-2">
              <legend className="text-xs text-gray-500">
                Receita bruta dos 12 meses anteriores (informada pelo contador;
                vazio = valor do sistema)
              </legend>
              <div className="grid gap-2 sm:grid-cols-4">
                {priorRevenueMonths(form.validFrom).map((m) => (
                  <CurrencyInput
                    key={m}
                    label={monthLabel(m)}
                    value={form.priorMonthlyRevenue[m] ?? 0}
                    onChange={(v) =>
                      set("priorMonthlyRevenue", {
                        ...form.priorMonthlyRevenue,
                        [m]: v,
                      })
                    }
                  />
                ))}
              </div>
            </fieldset>
          )}

          <Feedback error={error} ok={null} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryBtn}
              disabled={busy}
              onClick={save}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
              Salvar perfil
            </button>
            <button
              type="button"
              className={secondaryBtn}
              onClick={() => setForm(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      <Feedback error={form ? null : error} ok={ok} />
    </Card>
  );
}

function MonthCard({
  month,
  permissions,
  onChanged,
}: {
  month: string;
  permissions: FinanceUiPermissions;
  onChanged: () => void;
}) {
  const [assessment, setAssessment] = useState<AssessmentView | null>(null);
  const [preview, setPreview] = useState<PreviewView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [assessed, setAssessed] = useState(0);
  const [dueDate, setDueDate] = useState("");
  const [createEntry, setCreateEntry] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/painel/financeiro/impostos/${month}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(
        (d: {
          assessment: AssessmentView | null;
          preview: PreviewView | null;
        }) => {
          setAssessment(d.assessment);
          setPreview(d.preview);
          setAssessed(d.assessment?.assessedAmount ?? 0);
          setDueDate(d.assessment?.dueDate ?? "");
          setLoaded(true);
        },
      )
      .catch(() => setError("Não foi possível calcular o mês."));
  }, [month]);
  useEffect(load, [load]);

  async function act(
    method: "PUT" | "POST",
    url: string,
    body: unknown,
    done: string,
  ) {
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(url, method, body);
    setBusy(false);
    if (!res.ok) return setError(errorOf(data, "Operação não concluída."));
    setOk(done);
    setReason("");
    load();
    onChanged();
  }

  const base = `/api/painel/financeiro/impostos/${month}`;
  const closed = assessment?.status === "fechado";
  const shown = assessment ? assessmentShown(assessment) : null;

  return (
    <Card title={`Apuração de ${monthLabel(month)}`}>
      {!loaded ? (
        error ? (
          <Feedback error={error} ok={null} />
        ) : (
          <Loader2
            className="h-5 w-5 animate-spin text-gray-400"
            aria-label="Carregando"
          />
        )
      ) : (
        <>
          {preview?.status === "sem_perfil" && (
            <p className="text-sm text-gray-600">{preview.reason}</p>
          )}
          {preview?.status === "ok" && (
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat
                label="Base fiscal do mês"
                value={formatBRL(preview.revenue)}
              />
              <Stat
                label="RBT12"
                value={preview.rbt12 == null ? "—" : formatBRL(preview.rbt12)}
              />
              <Stat
                label="Alíquota efetiva"
                value={formatRate(preview.effectiveRate)}
              />
              <Stat
                label="Estimado"
                value={
                  preview.estimated == null ? "—" : formatBRL(preview.estimated)
                }
              />
            </div>
          )}
          {closed && assessment && (
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat
                label="Base fiscal (fechada)"
                value={formatBRL(assessment.revenueBase)}
              />
              <Stat
                label="Alíquota efetiva"
                value={formatRate(assessment.effectiveRate)}
              />
              <Stat
                label="Estimado"
                value={
                  assessment.estimatedAmount == null
                    ? "—"
                    : formatBRL(assessment.estimatedAmount)
                }
              />
              <Stat
                label="Apurado"
                value={
                  assessment.assessedAmount == null
                    ? "—"
                    : formatBRL(assessment.assessedAmount)
                }
              />
            </div>
          )}

          {(preview?.status === "ok"
            ? preview.reasons
            : (assessment?.reasons ?? [])
          ).map((r) => (
            <p
              key={r}
              className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{" "}
              {r}
            </p>
          ))}
          {preview?.status === "ok" &&
            preview.transitionEntryIds.length > 0 && (
              <p className="text-sm text-amber-800">
                {preview.transitionEntryIds.length} recebimento(s) com
                competência anterior a 2027 entraram pela data do recebimento.
                Se já foram tributados em 2026, marque-os em “Transição 2026 →
                2027”.
              </p>
            )}

          {assessment && (
            <p className="text-sm text-gray-600">
              {closed ? "Fechada" : "Gravada (aberta)"}
              {shown?.amount != null
                ? ` — ${formatBRL(shown.amount)} (${SOURCE_LABELS[shown.source]})`
                : ""}
              {assessment.dueDate
                ? ` — vence ${formatDateBR(assessment.dueDate)}`
                : ""}
              {assessment.paymentEntryId ? " — título de pagamento gerado" : ""}
              {assessment.reopenReason && !closed
                ? ` — reaberta: ${assessment.reopenReason}`
                : ""}
            </p>
          )}

          {!closed && preview?.status === "ok" && permissions.canEdit && (
            <div className="grid gap-3 sm:grid-cols-3">
              <CurrencyInput
                label="Valor apurado pelo contador"
                value={assessed}
                onChange={setAssessed}
              />
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Vencimento da guia
                </span>
                <BrDateInput
                  value={dueDate}
                  onChange={setDueDate}
                  className={inputClass}
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={busy}
                  onClick={() =>
                    act(
                      "PUT",
                      base,
                      {
                        assessedAmount: assessed > 0 ? assessed : null,
                        dueDate: dueDate || null,
                      },
                      "Apuração gravada.",
                    )
                  }
                >
                  Salvar apuração
                </button>
              </div>
            </div>
          )}

          {!closed && assessment && permissions.canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              {permissions.canCreate && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={createEntry}
                    onChange={(e) => setCreateEntry(e.target.checked)}
                  />
                  Gerar título de pagamento
                </label>
              )}
              <button
                type="button"
                className={secondaryBtn}
                disabled={busy}
                onClick={() =>
                  act(
                    "POST",
                    `${base}/fechar`,
                    {
                      createPaymentEntry: permissions.canCreate && createEntry,
                    },
                    "Apuração fechada.",
                  )
                }
              >
                Fechar apuração
              </button>
            </div>
          )}

          {closed && permissions.canEdit && (
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-xs text-gray-500">
                  Motivo da reabertura (exige aprovação financeira; fica no
                  histórico)
                </span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  className={inputClass}
                />
              </label>
              <button
                type="button"
                className={secondaryBtn}
                disabled={busy || reason.trim().length < 10}
                onClick={() =>
                  act(
                    "POST",
                    `${base}/reabrir`,
                    { reason },
                    "Apuração reaberta.",
                  )
                }
              >
                Reabrir apuração
              </button>
            </div>
          )}
          <Feedback error={error} ok={ok} />
        </>
      )}
    </Card>
  );
}

function YearCard({
  year,
  assessments,
  onPick,
}: {
  year: string;
  assessments: AssessmentView[];
  onPick: (month: string) => void;
}) {
  const total = useMemo(
    () => assessments.reduce((s, a) => s + (assessmentShown(a).amount ?? 0), 0),
    [assessments],
  );
  return (
    <Card title={`Apurações de ${year}`}>
      {assessments.length === 0 ? (
        <p className="text-sm text-gray-600">
          Nenhuma apuração gravada neste ano.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {assessments.map((a) => {
            const shown = assessmentShown(a);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onPick(a.periodMonth)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left hover:bg-gray-50"
                >
                  <span>
                    {monthLabel(a.periodMonth)} —{" "}
                    {a.status === "fechado" ? "fechada" : "aberta"}
                  </span>
                  <span className="font-medium">
                    {shown.amount == null ? "—" : formatBRL(shown.amount)}{" "}
                    <span className="text-xs text-gray-500">
                      ({SOURCE_LABELS[shown.source]})
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          <li className="flex min-h-11 items-center justify-between px-1 font-semibold">
            <span>Total</span>
            <span>{formatBRL(total)}</span>
          </li>
        </ul>
      )}
    </Card>
  );
}

function TransitionCard({ canEdit }: { canEdit: boolean }) {
  const [items, setItems] = useState<TransitionCandidateView[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    fetch("/api/painel/financeiro/impostos/transicao")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => {
        setItems(d.candidates);
        setSelected(new Set());
      })
      .catch(() =>
        setError("Não foi possível carregar os lançamentos de transição."),
      );
  }, []);

  function toggle(id: number) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function mark(undo: boolean) {
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(
      "/api/painel/financeiro/impostos/transicao",
      "POST",
      {
        entryIds: [...selected],
        undo,
        accountantConfirmation: confirmed,
      },
    );
    setBusy(false);
    if (!res.ok)
      return setError(
        errorOf(data, "Não foi possível atualizar os lançamentos."),
      );
    setOk(
      `${String(data.updated ?? 0)} lançamento(s) ${undo ? "desmarcado(s)" : "marcado(s)"}.`,
    );
    setConfirmed(false);
    load();
  }

  return (
    <Card title="Transição 2026 → 2027">
      <p className="text-sm text-gray-600">
        Receitas com competência até 2026 recebidas a partir de 2027 entram na
        base pelo recebimento. Marque como “já tributado” só o que o contador
        confirmar que foi oferecido em 2026 — nada é marcado automaticamente.
      </p>
      {items === null ? (
        <button type="button" className={secondaryBtn} onClick={load}>
          Ver lançamentos de transição
        </button>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-600">Nenhum lançamento em transição.</p>
      ) : (
        <>
          <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto text-sm">
            {items.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-11 items-center gap-3 px-1">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={selected.has(item.id)}
                    disabled={!canEdit}
                    onChange={() => toggle(item.id)}
                  />
                  <span className="flex-1">
                    {item.description}
                    <span className="block text-xs text-gray-500">
                      Competência {monthLabel(item.competence)} — vence{" "}
                      {formatDateBR(item.dueDate)}
                      {item.previouslyTaxed
                        ? " — já marcado como tributado"
                        : ""}
                    </span>
                  </span>
                  <span className="font-medium">
                    {formatBRL(item.officeAmount)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {canEdit && (
            <div className="space-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                O contador validou esta lista (ação registrada no histórico;
                exige aprovação financeira)
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={busy || !confirmed || selected.size === 0}
                  onClick={() => mark(false)}
                >
                  Marcar como já tributado
                </button>
                <button
                  type="button"
                  className={secondaryBtn}
                  disabled={busy || !confirmed || selected.size === 0}
                  onClick={() => mark(true)}
                >
                  Desfazer marcação
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <Feedback error={error} ok={ok} />
    </Card>
  );
}
