"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2, Plus } from "lucide-react";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { Select } from "@/components/ui/Select";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { newRequestKey } from "@/lib/request-key";
import { defaultGuideDueDate, fromCents } from "@/lib/socios/rules";
import type { FinanceUiPermissions } from "@/lib/financeiro/recurrence/presentation";
import {
  currentPlan,
  previewDistributionAlert,
  previewProLabore,
  STRUCTURE_LABELS,
  type PartnerSettingsView,
  type PartnersSummaryView,
  type PartnerView,
} from "./socios-client";

const inputClass =
  "min-h-11 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const primaryBtn =
  "inline-flex min-h-11 items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50";

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data: data as Record<string, unknown> };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "good" | "warn";
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p
        className={
          tone === "good"
            ? "text-lg font-bold text-emerald-700"
            : tone === "warn"
              ? "text-lg font-bold text-amber-700"
              : "text-lg font-bold text-gray-900"
        }
      >
        {value}
      </p>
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

export default function SociosPanel({
  permissions,
}: {
  permissions: FinanceUiPermissions;
}) {
  const [year, setYear] = useState(() => saoPauloDateKey().slice(0, 4));
  const [partners, setPartners] = useState<PartnerView[] | null>(null);
  const [settings, setSettings] = useState<PartnerSettingsView | null>(null);
  const [summary, setSummary] = useState<PartnersSummaryView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    Promise.all([
      fetch("/api/painel/financeiro/socios").then((r) =>
        r.ok ? r.json() : Promise.reject(r.status),
      ),
      fetch(`/api/painel/financeiro/socios/resumo?ano=${year}`).then((r) =>
        r.ok ? r.json() : Promise.reject(r.status),
      ),
    ])
      .then(([list, resumo]) => {
        setPartners(list.partners);
        setSettings(list.settings);
        setSummary(resumo);
      })
      .catch(() =>
        setLoadError("Não foi possível carregar sócios e retiradas."),
      );
  }, [year]);

  useEffect(load, [load]);

  const nameOf = useMemo(() => {
    const map = new Map((partners ?? []).map((p) => [p.id, p.name]));
    return (id: number) => map.get(id) ?? `Sócio #${id}`;
  }, [partners]);

  const years = useMemo(() => {
    const now = Number(saoPauloDateKey().slice(0, 4));
    return [now + 1, now, now - 1, now - 2].map(String);
  }, []);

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
          <h1 className="text-2xl font-bold text-gray-900">
            Sócios e retiradas
          </h1>
          <p className="text-sm text-gray-600">
            Pró-labore com encargos separados, distribuição de lucros e quanto
            dá para retirar com segurança.
          </p>
        </div>
        <label className="w-36">
          <span className="mb-1 block text-xs text-gray-500">Ano</span>
          <Select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            placeholder=""
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </label>
      </header>

      {loadError && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-red-50 p-3 text-sm text-danger"
        >
          {loadError}
        </p>
      )}

      {!partners || !summary || !settings ? (
        !loadError && (
          <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Carregando…
          </div>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title={`Lucro e distribuição em ${summary.year}`}>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Stat
                  label="Lucro gerencial"
                  value={formatBRL(summary.profit.ytdProfit)}
                />
                <Stat
                  label="Já distribuído"
                  value={formatBRL(summary.profit.distributed)}
                />
                <Stat
                  label="Disponível"
                  value={formatBRL(summary.profit.available)}
                  tone="good"
                />
              </div>
              {summary.profit.marginTarget != null &&
                summary.profit.margin != null && (
                  <p className="text-xs text-gray-500">
                    Margem {summary.profit.margin.toFixed(1)}% · meta{" "}
                    {summary.profit.marginTarget.toFixed(1)}%
                  </p>
                )}
              <p className="text-xs text-gray-500">
                Lucro pelo caixa (DRE gerencial). Distribuição fica fora do
                resultado.
              </p>
            </Card>
            <Card title="Simulador de retirada (hoje)">
              <dl className="space-y-1 text-sm">
                {(
                  [
                    [
                      "Resultado acumulado registrado",
                      summary.withdrawal.cash,
                      false,
                    ],
                    [
                      "Compromissos a pagar",
                      summary.withdrawal.futureCommitments,
                      true,
                    ],
                    ["Reserva tributária", summary.withdrawal.taxReserve, true],
                    [
                      "Reserva operacional",
                      summary.withdrawal.operationalReserve,
                      true,
                    ],
                  ] as const
                ).map(([label, value, minus]) => (
                  <div key={label} className="flex justify-between gap-2">
                    <dt className="text-gray-600">{label}</dt>
                    <dd className="font-medium text-gray-900">
                      {minus ? "− " : ""}
                      {formatBRL(value)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between gap-2 border-t border-gray-100 pt-2">
                  <dt className="font-semibold text-gray-900">Pode retirar</dt>
                  <dd className="text-lg font-bold text-emerald-700">
                    {formatBRL(summary.withdrawal.available)}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-gray-500">
                Não é saldo bancário: usa os lançamentos registrados no sistema.
              </p>
            </Card>
          </div>

          <PartnersCard
            partners={partners}
            permissions={permissions}
            onChanged={load}
          />

          {partners.length > 0 && permissions.canCreate && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ProLaboreForm
                partners={partners}
                settings={settings}
                onDone={load}
              />
              <DistributionForm
                partners={partners}
                summary={summary}
                onDone={load}
              />
            </div>
          )}

          <Card title={`Distribuições por sócio e mês — ${summary.year}`}>
            {summary.distributions.length === 0 ? (
              <p className="text-sm text-gray-400">
                Nenhuma distribuição neste ano.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <caption className="sr-only">
                    Distribuições de lucros agregadas por sócio e mês
                  </caption>
                  <thead className="text-left text-xs uppercase text-gray-500">
                    <tr>
                      <th className="py-2 pr-3">Sócio</th>
                      <th className="py-2 pr-3">Mês</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Acumulado no ano</th>
                      <th className="py-2">Alertas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {summary.distributions.map((d) => (
                      <tr key={`${d.partnerId}-${d.month}`}>
                        <td className="py-2 pr-3">{nameOf(d.partnerId)}</td>
                        <td className="py-2 pr-3">{`${d.month.slice(5, 7)}/${d.month.slice(0, 4)}`}</td>
                        <td className="py-2 pr-3 font-medium">
                          {formatBRL(d.amount)}
                        </td>
                        <td className="py-2 pr-3">{formatBRL(d.yearTotal)}</td>
                        <td className="py-2 text-xs">
                          {d.exceedsMonthly && (
                            <span className="block text-amber-700">
                              Acima de R$ 50 mil no mês: retenção de 10% (
                              {formatBRL(d.retention)})
                            </span>
                          )}
                          {d.exceedsAnnual && (
                            <span className="block text-amber-700">
                              Passou de R$ 600 mil no ano
                            </span>
                          )}
                          {!d.exceedsMonthly && !d.exceedsAnnual && (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title={`Pró-labore lançado — ${summary.year}`}>
            {summary.proLabore.length === 0 ? (
              <p className="text-sm text-gray-400">
                Nenhum pró-labore neste ano.
              </p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {summary.proLabore.map((p) => (
                  <li
                    key={`${p.partnerId}-${p.competenceMonth}`}
                    className="flex flex-wrap justify-between gap-2 py-2"
                  >
                    <span>
                      {nameOf(p.partnerId)} · {p.competenceMonth.slice(5, 7)}/
                      {p.competenceMonth.slice(0, 4)}
                    </span>
                    <span className="text-gray-600">
                      bruto {formatBRL(p.gross)} · líquido {formatBRL(p.net)} ·
                      custo {formatBRL(p.gross + p.employerCharge)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {permissions.canEdit && (
            <SettingsCard
              settings={settings}
              onSaved={setSettings}
              onChanged={load}
            />
          )}
        </>
      )}
    </div>
  );
}

/* --------------------------------- sócios -------------------------------- */

function PartnersCard({
  partners,
  permissions,
  onChanged,
}: {
  partners: PartnerView[];
  permissions: FinanceUiPermissions;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [share, setShare] = useState("100");
  const [startDate, setStartDate] = useState("");
  const [planFor, setPlanFor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addPartner() {
    setBusy(true);
    setError(null);
    const { res, data } = await send("/api/painel/financeiro/socios", "POST", {
      name,
      sharePercent: share,
      startDate,
    });
    setBusy(false);
    if (!res.ok)
      return setError((data.error as string) || "Não foi possível salvar");
    setAdding(false);
    setName("");
    onChanged();
  }

  return (
    <Card title="Sócios">
      {partners.length === 0 && (
        <p className="text-sm text-gray-500">
          Cadastre o(s) sócio(s) para lançar pró-labore e distribuições.
        </p>
      )}
      <ul className="divide-y divide-gray-100">
        {partners.map((p) => {
          const plan = currentPlan(p);
          return (
            <li key={p.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {p.name}{" "}
                    <span className="text-gray-500">· {p.sharePercent}%</span>
                    {p.endDate && (
                      <span className="text-gray-400">
                        {" "}
                        · até {formatDateBR(p.endDate)}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-gray-500">
                    {plan
                      ? plan.mode === "fixo"
                        ? `Pró-labore fixo ${formatBRL(plan.amount ?? 0)} desde ${formatDateBR(plan.validFrom)} · INSS ${plan.inssRate}% · patronal ${plan.employerRate}%`
                        : `Pró-labore ${plan.referencePercent}% de ${plan.referenceLabel} desde ${formatDateBR(plan.validFrom)}`
                      : "Sem plano de pró-labore"}
                  </p>
                </div>
                {permissions.canEdit && (
                  <button
                    type="button"
                    onClick={() => setPlanFor(planFor === p.id ? null : p.id)}
                    aria-expanded={planFor === p.id}
                    className="min-h-11 px-2 text-sm text-primary-dark hover:underline"
                  >
                    {plan ? "Novo plano" : "Definir plano"}
                  </button>
                )}
              </div>
              {planFor === p.id && (
                <PlanForm
                  partnerId={p.id}
                  onDone={() => {
                    setPlanFor(null);
                    onChanged();
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
      {permissions.canCreate && (
        <>
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            aria-expanded={adding}
            className="inline-flex min-h-11 items-center gap-1 text-sm text-primary-dark hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden /> Adicionar sócio
          </button>
          {adding && (
            <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-3">
              <label>
                <span className="mb-1 block text-xs text-gray-500">Nome</span>
                <input
                  value={name}
                  maxLength={200}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-xs text-gray-500">
                  Participação (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  inputMode="decimal"
                  value={share}
                  onChange={(e) => setShare(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1 block text-xs text-gray-500">Início</span>
                <BrDateInput
                  value={startDate}
                  onChange={setStartDate}
                  className={inputClass}
                />
              </label>
              <div className="sm:col-span-3">
                <Feedback error={error} ok={null} />
                <button
                  type="button"
                  onClick={addPartner}
                  disabled={busy}
                  className={primaryBtn}
                >
                  {busy && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  )}{" "}
                  Salvar sócio
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function PlanForm({
  partnerId,
  onDone,
}: {
  partnerId: number;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"fixo" | "percentual_referencia">("fixo");
  const [amount, setAmount] = useState(0);
  const [referencePercent, setReferencePercent] = useState("");
  const [referenceLabel, setReferenceLabel] = useState("");
  const [inssRate, setInssRate] = useState("11");
  const [employerRate, setEmployerRate] = useState("20");
  const [validFrom, setValidFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const { res, data } = await send(
      `/api/painel/financeiro/socios/${partnerId}/planos`,
      "POST",
      {
        mode,
        amount: mode === "fixo" ? amount : undefined,
        referencePercent:
          mode === "percentual_referencia" ? referencePercent : undefined,
        referenceLabel:
          mode === "percentual_referencia" ? referenceLabel : undefined,
        inssRate,
        employerRate,
        validFrom,
      },
    );
    setBusy(false);
    if (!res.ok)
      return setError((data.error as string) || "Não foi possível salvar");
    onDone();
  }

  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-3">
      <label>
        <span className="mb-1 block text-xs text-gray-500">Tipo</span>
        <Select
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
          placeholder=""
        >
          <option value="fixo">Valor fixo</option>
          <option value="percentual_referencia">% de uma referência</option>
        </Select>
      </label>
      {mode === "fixo" ? (
        <CurrencyInput
          label="Valor bruto"
          value={amount}
          onChange={setAmount}
        />
      ) : (
        <>
          <label>
            <span className="mb-1 block text-xs text-gray-500">Percentual</span>
            <input
              type="number"
              min={0}
              max={100}
              inputMode="decimal"
              value={referencePercent}
              onChange={(e) => setReferencePercent(e.target.value)}
              className={inputClass}
            />
          </label>
          <label>
            <span className="mb-1 block text-xs text-gray-500">Referência</span>
            <input
              value={referenceLabel}
              maxLength={120}
              placeholder="Ex.: faturamento do mês"
              onChange={(e) => setReferenceLabel(e.target.value)}
              className={inputClass}
            />
          </label>
        </>
      )}
      <label>
        <span className="mb-1 block text-xs text-gray-500">
          INSS do sócio (%)
        </span>
        <input
          type="number"
          min={0}
          max={100}
          value={inssRate}
          onChange={(e) => setInssRate(e.target.value)}
          className={inputClass}
        />
      </label>
      <label>
        <span className="mb-1 block text-xs text-gray-500">Patronal (%)</span>
        <input
          type="number"
          min={0}
          max={100}
          value={employerRate}
          onChange={(e) => setEmployerRate(e.target.value)}
          className={inputClass}
        />
      </label>
      <label>
        <span className="mb-1 block text-xs text-gray-500">
          Vale a partir de
        </span>
        <BrDateInput
          value={validFrom}
          onChange={setValidFrom}
          className={inputClass}
        />
      </label>
      <div className="sm:col-span-3">
        <p className="mb-2 text-xs text-gray-500">
          O plano vigente é encerrado na véspera. O sistema não sugere valor.
        </p>
        <Feedback error={error} ok={null} />
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className={primaryBtn}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
          Salvar plano
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ pró-labore ------------------------------- */

function ProLaboreForm({
  partners,
  settings,
  onDone,
}: {
  partners: PartnerView[];
  settings: PartnerSettingsView;
  onDone: () => void;
}) {
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? 0);
  const [competence, setCompetence] = useState(() =>
    saoPauloDateKey().slice(0, 7),
  );
  const [paymentDate, setPaymentDate] = useState("");
  const [guideDueDate, setGuideDueDate] = useState("");
  const partner = partners.find((p) => p.id === partnerId) ?? null;
  const plan = partner ? currentPlan(partner) : null;
  const [gross, setGross] = useState(0);
  const [irrf, setIrrf] = useState(0);
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (plan?.mode === "fixo" && plan.amount) setGross(plan.amount);
  }, [plan?.id, plan?.mode, plan?.amount]);

  const preview = previewProLabore({
    gross,
    irrf,
    plan,
    inssCeiling: settings.inssCeiling,
  });
  const validCompetence = /^\d{4}-\d{2}$/.test(competence);

  async function submit() {
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(
      "/api/painel/financeiro/socios/pro-labore",
      "POST",
      {
        partnerId,
        competenceMonth: competence,
        paymentDate,
        guideDueDate: guideDueDate || undefined,
        grossAmount: gross,
        irrfWithheld: irrf,
        requestKey,
      },
    );
    setBusy(false);
    if (!res.ok)
      return setError((data.error as string) || "Não foi possível lançar");
    setRequestKey(newRequestKey());
    setOk(
      "Pró-labore lançado. Os títulos estão abertos no Financeiro para baixa.",
    );
    onDone();
  }

  return (
    <Card title="Lançar pró-labore">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label>
          <span className="mb-1 block text-xs text-gray-500">Sócio</span>
          <Select
            value={String(partnerId)}
            onChange={(e) => setPartnerId(Number(e.target.value))}
            placeholder=""
          >
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Competência</span>
          <input
            type="month"
            value={competence}
            onChange={(e) => setCompetence(e.target.value)}
            className={inputClass}
          />
        </label>
        <CurrencyInput label="Bruto" value={gross} onChange={setGross} />
        <CurrencyInput
          label="IRRF retido (informado)"
          value={irrf}
          onChange={setIrrf}
        />
        <label>
          <span className="mb-1 block text-xs text-gray-500">
            Pagamento ao sócio
          </span>
          <BrDateInput
            value={paymentDate}
            onChange={setPaymentDate}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">
            Vencimento INSS/IRRF
            {validCompetence
              ? ` (padrão ${formatDateBR(defaultGuideDueDate(competence))})`
              : ""}
          </span>
          <BrDateInput
            value={guideDueDate}
            onChange={setGuideDueDate}
            className={inputClass}
          />
        </label>
      </div>
      {preview && (
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-gray-50 p-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-gray-500">INSS retido</dt>
            <dd>{formatBRL(fromCents(preview.inssCents))}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Patronal</dt>
            <dd>{formatBRL(fromCents(preview.employerCents))}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Sócio recebe</dt>
            <dd className="font-semibold">
              {formatBRL(fromCents(preview.netCents))}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-xs text-gray-500">
              Custo do escritório (bruto + patronal)
            </dt>
            <dd className="font-semibold">
              {formatBRL(fromCents(preview.officeCostCents))}
            </dd>
          </div>
        </dl>
      )}
      <p className="text-xs text-gray-500">
        Retenções saem do bruto e não são custo extra. Confira o IRRF na tabela
        vigente.
      </p>
      <Feedback error={error} ok={ok} />
      <button
        type="button"
        onClick={submit}
        disabled={busy || !preview || !paymentDate || !validCompetence}
        className={primaryBtn}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
        Lançar pró-labore
      </button>
    </Card>
  );
}

/* ------------------------------ distribuição ----------------------------- */

function DistributionForm({
  partners,
  summary,
  onDone,
}: {
  partners: PartnerView[];
  summary: PartnersSummaryView;
  onDone: () => void;
}) {
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? 0);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [above, setAbove] = useState<{ available: number } | null>(null);
  const [confirmAbove, setConfirmAbove] = useState(false);
  const [reason, setReason] = useState("");
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const alert = previewDistributionAlert(summary, partnerId, date, amount);

  async function submit() {
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(
      "/api/painel/financeiro/socios/distribuicoes",
      "POST",
      {
        partnerId,
        amount,
        distributionDate: date,
        notes: notes || undefined,
        aboveProfitConfirmed: above && confirmAbove ? true : undefined,
        aboveProfitReason: above && confirmAbove ? reason : undefined,
        requestKey,
      },
    );
    setBusy(false);
    if (res.status === 409 && data.code === "ABOVE_PROFIT") {
      setAbove({ available: Number(data.availableProfit ?? 0) });
      return setError(data.error as string);
    }
    if (!res.ok)
      return setError((data.error as string) || "Não foi possível lançar");
    setRequestKey(newRequestKey());
    setAbove(null);
    setConfirmAbove(false);
    setReason("");
    setOk("Distribuição lançada como título aberto no Financeiro.");
    onDone();
  }

  return (
    <Card title="Distribuir lucros">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label>
          <span className="mb-1 block text-xs text-gray-500">Sócio</span>
          <Select
            value={String(partnerId)}
            onChange={(e) => setPartnerId(Number(e.target.value))}
            placeholder=""
          >
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        <CurrencyInput label="Valor" value={amount} onChange={setAmount} />
        <label>
          <span className="mb-1 block text-xs text-gray-500">Data</span>
          <BrDateInput value={date} onChange={setDate} className={inputClass} />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Observação</span>
          <input
            value={notes}
            maxLength={1000}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      {alert && (alert.exceedsMonthly || alert.exceedsAnnual) && (
        <div
          role="status"
          className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div>
            {alert.exceedsMonthly && (
              <p>
                No mês, este sócio passa a receber{" "}
                {formatBRL(fromCents(alert.monthTotalCents))}: acima de R$ 50
                mil há retenção de 10% sobre o total (
                {formatBRL(fromCents(alert.retentionCents))}) — Lei 15.270/2025.
              </p>
            )}
            {alert.exceedsAnnual && (
              <p>
                No ano, passa de R$ 600 mil (
                {formatBRL(fromCents(alert.yearTotalCents))}). Avalie com o
                contador.
              </p>
            )}
          </div>
        </div>
      )}
      {above && (
        <div className="space-y-2 rounded-lg border border-danger/30 bg-red-50 p-3 text-sm">
          <p>Disponível pelo lucro apurado: {formatBRL(above.available)}.</p>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={confirmAbove}
              onChange={(e) => setConfirmAbove(e.target.checked)}
              className="h-5 w-5"
            />
            Confirmo a distribuição acima do lucro apurado
          </label>
          {confirmAbove && (
            <label className="block">
              <span className="mb-1 block text-xs text-gray-600">
                Motivo (mínimo 10 caracteres)
              </span>
              <input
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                className={inputClass}
              />
            </label>
          )}
        </div>
      )}
      <Feedback error={error} ok={ok} />
      <button
        type="button"
        onClick={submit}
        disabled={
          busy ||
          !(amount > 0) ||
          !date ||
          (above != null && (!confirmAbove || reason.trim().length < 10))
        }
        className={primaryBtn}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
        Lançar distribuição
      </button>
    </Card>
  );
}

/* ------------------------------ configuração ----------------------------- */

function SettingsCard({
  settings,
  onSaved,
  onChanged,
}: {
  settings: PartnerSettingsView;
  onSaved: (s: PartnerSettingsView) => void;
  onChanged: () => void;
}) {
  const [structure, setStructure] = useState(settings.structure);
  const [operationalReserve, setOperationalReserve] = useState(
    settings.operationalReserveAmount,
  );
  const [taxReservePercent, setTaxReservePercent] = useState(
    String(settings.taxReservePercent),
  );
  const [marginTarget, setMarginTarget] = useState(
    settings.marginTargetPercent?.toString() ?? "",
  );
  const [inssCeiling, setInssCeiling] = useState(settings.inssCeiling ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setOk(null);
    const { res, data } = await send(
      "/api/painel/financeiro/socios/configuracao",
      "PUT",
      {
        structure,
        operationalReserveAmount: operationalReserve,
        taxReservePercent,
        marginTargetPercent: marginTarget,
        inssCeiling: inssCeiling > 0 ? inssCeiling : "",
      },
    );
    setBusy(false);
    if (!res.ok)
      return setError((data.error as string) || "Não foi possível salvar");
    onSaved(data.settings as PartnerSettingsView);
    setOk("Configuração salva.");
    onChanged();
  }

  return (
    <Card title="Configuração">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label>
          <span className="mb-1 block text-xs text-gray-500">Estrutura</span>
          <Select
            value={structure}
            onChange={(e) => setStructure(e.target.value)}
            placeholder=""
          >
            {Object.entries(STRUCTURE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <CurrencyInput
          label="Reserva operacional"
          value={operationalReserve}
          onChange={setOperationalReserve}
        />
        <label>
          <span className="mb-1 block text-xs text-gray-500">
            Reserva tributária (% da receita do ano)
          </span>
          <input
            type="number"
            min={0}
            max={100}
            inputMode="decimal"
            value={taxReservePercent}
            onChange={(e) => setTaxReservePercent(e.target.value)}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">
            Meta de margem (%)
          </span>
          <input
            type="number"
            min={0}
            max={100}
            inputMode="decimal"
            value={marginTarget}
            onChange={(e) => setMarginTarget(e.target.value)}
            className={inputClass}
          />
        </label>
        <CurrencyInput
          label="Teto do INSS (informado)"
          value={inssCeiling}
          onChange={setInssCeiling}
        />
      </div>
      <Feedback error={error} ok={ok} />
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className={primaryBtn}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{" "}
        Salvar configuração
      </button>
    </Card>
  );
}
