/**
 * Telas da demonstração da landing, desenhadas com o mesmo vocabulário do
 * painel (faixa azul, cartões brancos com ícone colorido, selos de situação,
 * quadro por etapas). Todos os dados são fictícios.
 *
 * Sem `<p>`/`<h*>` aqui dentro: o `globals.css` põe margem neles e a tela
 * ficaria desalinhada do painel de verdade. E `text-[12px]` no lugar de
 * `text-xs`: o `globals.css` força cinza `!important` em `.text-xs.font-semibold`
 * e `.font-medium.text-xs`, o que apagaria o texto branco dos botões.
 */

import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  Scale,
  Search,
  TrendingUp,
  Upload,
  UserPlus,
} from "lucide-react";
import type { ReactNode } from "react";
import type { MODULES } from "./content";

type ModuleId = (typeof MODULES)[number]["id"];
type Tone = "green" | "amber" | "blue" | "red" | "gray" | "violet";

const TONES: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-800",
  blue: "bg-blue-50 text-blue-800",
  red: "bg-red-50 text-red-700",
  gray: "bg-neutral-light text-legis-navy",
  violet: "bg-violet-50 text-violet-800",
};

const CARD = "rounded-xl border border-gray-200 bg-white";

function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

function PrimaryButton({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-legis-navy px-3 py-1.5 text-[12px] font-semibold text-neutral-white">
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

function GhostButton({
  icon: Icon,
  children,
}: {
  icon: typeof Plus;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-700">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

function PageTitle({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="text-xl font-bold tracking-tight text-legis-ink">
          {title}
        </div>
        <div className="text-[12px] text-legis-muted">{subtitle}</div>
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
  );
}

function Stat({
  icon: Icon,
  tone,
  value,
  label,
}: {
  icon: typeof Plus;
  tone: string;
  value: string;
  label: string;
}) {
  return (
    <div className={`${CARD} p-3`}>
      <span className={`mb-2 inline-flex rounded-lg p-1.5 ${tone}`}>
        <Icon className="h-3.5 w-3.5 text-neutral-white" aria-hidden="true" />
      </span>
      <div className="text-base font-bold text-gray-900">{value}</div>
      <div className="text-[11px] text-gray-500">{label}</div>
    </div>
  );
}

function SearchBar({ placeholder }: { placeholder: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[12px] text-gray-500">
      <Search className="h-3.5 w-3.5" aria-hidden="true" />
      {placeholder}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const cols = `grid gap-3 px-3 ${
    head.length === 4
      ? "grid-cols-[1.4fr_1fr_9.5rem] sm:grid-cols-[1.4fr_1fr_0.8fr_9.5rem]"
      : "grid-cols-[1.4fr_1fr_9.5rem]"
  }`;
  // Com 4 colunas, a 3ª some no celular.
  const hideThird = head.length === 4;
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div
        className={`${cols} border-b border-gray-200 bg-gray-50 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500`}
      >
        {head.map((cell, index) => (
          <span
            key={cell}
            className={hideThird && index === 2 ? "hidden sm:block" : ""}
          >
            {cell}
          </span>
        ))}
      </div>
      {rows.map((row, rowIndex) => (
        <div
          key={rowIndex}
          className={`${cols} items-center border-b border-gray-100 py-2.5 text-[12px] text-gray-700 last:border-0`}
        >
          {row.map((cell, index) => (
            <span
              key={index}
              className={`min-w-0 truncate ${
                hideThird && index === 2 ? "hidden sm:block" : ""
              } ${index === 0 ? "font-medium text-legis-ink" : ""}`}
            >
              {cell}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function DashboardScreen() {
  const bars = [
    [40, 22],
    [55, 30],
    [48, 26],
    [70, 34],
    [62, 28],
    [80, 36],
  ];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-legis-navy px-4 py-4 text-neutral-white">
        <div>
          <div className="text-xl font-bold tracking-tight">Bom dia</div>
          <div className="text-[12px] text-legis-mist">
            Resumo do escritório no período
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12px] font-medium text-legis-navy">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Atualizar
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {["Novo cliente", "Novo processo", "Nova ação"].map((label) => (
          <GhostButton key={label} icon={Plus}>
            {label}
          </GhostButton>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          icon={Scale}
          tone="bg-legis-navy"
          value="12"
          label="Processos ativos"
        />
        <Stat
          icon={CalendarClock}
          tone="bg-blue-600"
          value="3"
          label="Prazos na semana"
        />
        <Stat
          icon={UserPlus}
          tone="bg-sky-600"
          value="4"
          label="Clientes novos"
        />
        <Stat
          icon={TrendingUp}
          tone="bg-emerald-600"
          value="R$ 8.450"
          label="Recebido no mês"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
        <div className={`${CARD} p-3`}>
          <div className="text-sm font-semibold text-gray-900">
            Prazos e audiências
          </div>
          {[
            ["Contestação", "Cliente Exemplo A", "Vence hoje", "amber"],
            [
              "Audiência de conciliação",
              "Cliente Exemplo B",
              "Amanhã 09h",
              "blue",
            ],
            ["Recurso ordinário", "Cliente Exemplo C", "No prazo", "green"],
          ].map(([title, client, status, tone]) => (
            <div
              key={title}
              className="flex items-center justify-between gap-2 border-b border-gray-100 py-2 last:border-0"
            >
              <span className="min-w-0">
                <span className="block truncate text-[12px] text-gray-800">
                  {title}
                </span>
                <span className="block truncate text-[11px] text-gray-500">
                  {client}
                </span>
              </span>
              <Badge tone={tone as Tone}>{status}</Badge>
            </div>
          ))}
        </div>
        <div className={`${CARD} p-3`}>
          <div className="text-sm font-semibold text-gray-900">
            Receitas e despesas
          </div>
          <div
            className="mt-3 flex h-28 items-end justify-between gap-2"
            aria-hidden="true"
          >
            {bars.map(([income, cost], index) => (
              <span
                key={index}
                className="flex h-full flex-1 items-end gap-0.5"
              >
                <span
                  className="flex-1 rounded-t bg-emerald-500"
                  style={{ height: `${income}%` }}
                />
                <span
                  className="flex-1 rounded-t bg-red-300"
                  style={{ height: `${cost}%` }}
                />
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-3 text-[11px] text-gray-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Receitas
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-red-300" /> Despesas
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function MonitoringScreen() {
  return (
    <div className="space-y-3">
      <PageTitle
        title="Publicações"
        subtitle="OAB 000000 · UF RS"
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Sincronização concluída
          </span>
        }
      />
      <div className="grid grid-cols-3 gap-3">
        {[
          ["84", "Processos localizados"],
          ["12", "Novas movimentações"],
          ["76", "Dados importados"],
        ].map(([value, label]) => (
          <div key={label} className={`${CARD} p-3`}>
            <div className="text-lg font-bold text-legis-navy">{value}</div>
            <div className="text-[11px] text-gray-500">{label}</div>
          </div>
        ))}
      </div>
      <Table
        head={["Processo", "Órgão", "Situação"]}
        rows={[
          [
            "0000123-45.2026.5.04.0001",
            "Vara do Trabalho exemplo",
            <Badge key="a" tone="blue">
              Nova
            </Badge>,
          ],
          [
            "0000456-78.2025.8.21.0001",
            "Vara Cível exemplo",
            <Badge key="b" tone="green">
              Vinculada
            </Badge>,
          ],
          [
            "0000789-01.2025.8.21.0002",
            "Juizado exemplo",
            <Badge key="c" tone="amber">
              Aguardando conferência
            </Badge>,
          ],
          [
            "0000321-09.2024.5.04.0003",
            "Vara do Trabalho exemplo",
            <Badge key="d" tone="green">
              Vinculada
            </Badge>,
          ],
        ]}
      />
    </div>
  );
}

function ProcessosScreen() {
  return (
    <div className="space-y-3">
      <PageTitle
        title="Processos"
        subtitle="12 processos ativos"
        actions={<PrimaryButton>Novo processo</PrimaryButton>}
      />
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <SearchBar placeholder="Buscar por número, cliente ou parte" />
        <div className="flex rounded-lg border border-gray-200 bg-white p-1 text-[12px]">
          <span className="rounded-md bg-legis-navy px-2.5 py-1 text-neutral-white">
            Em andamento
          </span>
          <span className="px-2.5 py-1 text-gray-500">Arquivados</span>
        </div>
      </div>
      <Table
        head={["Processo", "Cliente", "Área", "Situação"]}
        rows={[
          [
            "0000123-45.2026.5.04.0001",
            "Cliente Exemplo A",
            "Trabalhista",
            <Badge key="a" tone="blue">
              Audiência agendada
            </Badge>,
          ],
          [
            "0000456-78.2025.8.21.0001",
            "Cliente Exemplo B",
            "Cível",
            <Badge key="b" tone="green">
              Em andamento
            </Badge>,
          ],
          [
            "0000789-01.2025.8.21.0002",
            "Cliente Exemplo C",
            "Consumidor",
            <Badge key="c" tone="amber">
              Prazo na semana
            </Badge>,
          ],
          [
            "0000321-09.2024.5.04.0003",
            "Cliente Exemplo D",
            "Trabalhista",
            <Badge key="d" tone="gray">
              Documento anexado
            </Badge>,
          ],
        ]}
      />
    </div>
  );
}

function ClientesScreen() {
  const clients = [
    ["CA", "Cliente Exemplo A", "Pessoa física", "2 processos", "Trabalhista"],
    ["CB", "Cliente Exemplo B", "Pessoa jurídica", "1 processo", "Cível"],
    ["CC", "Cliente Exemplo C", "Pessoa física", "3 processos", "Consumidor"],
    [
      "CD",
      "Cliente Exemplo D",
      "Pessoa física",
      "Atendimento registrado",
      "Família",
    ],
  ];
  return (
    <div className="space-y-3">
      <PageTitle
        title="Clientes"
        subtitle="Cadastro, atendimentos e processos"
        actions={
          <>
            <span className="hidden sm:inline-flex">
              <GhostButton icon={Upload}>Importar planilha</GhostButton>
            </span>
            <PrimaryButton>Novo cliente</PrimaryButton>
          </>
        }
      />
      <SearchBar placeholder="Buscar cliente por nome, CPF ou e-mail" />
      <div className="grid gap-3 sm:grid-cols-2">
        {clients.map(([initials, name, kind, detail, area]) => (
          <div key={name} className={`${CARD} flex items-center gap-3 p-3`}>
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-legis-navy text-sm font-bold text-legis-gold-light">
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-legis-ink">
                {name}
              </span>
              <span className="block truncate text-[11px] text-gray-500">
                {kind} · {detail}
              </span>
            </span>
            <Badge tone="gray">{area}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

function AcoesScreen() {
  const columns: {
    title: string;
    dot: string;
    cards: [string, string, string, string][];
  }[] = [
    {
      title: "Nova",
      dot: "bg-gray-400",
      cards: [
        ["Petição inicial", "Cliente Exemplo A", "02/12", "border-l-red-500"],
        [
          "Juntar documentos",
          "Cliente Exemplo D",
          "05/12",
          "border-l-emerald-500",
        ],
      ],
    },
    {
      title: "Em andamento",
      dot: "bg-blue-500",
      cards: [
        ["Contestação", "Cliente Exemplo B", "Hoje", "border-l-red-500"],
        [
          "Cálculo de verbas",
          "Cliente Exemplo C",
          "04/12",
          "border-l-amber-500",
        ],
      ],
    },
    {
      title: "Aguardando",
      dot: "bg-amber-500",
      cards: [
        [
          "Retorno do cliente",
          "Cliente Exemplo C",
          "03/12",
          "border-l-amber-500",
        ],
      ],
    },
    {
      title: "Concluída",
      dot: "bg-emerald-500",
      cards: [
        [
          "Procuração assinada",
          "Cliente Exemplo A",
          "Feita",
          "border-l-emerald-500",
        ],
      ],
    },
  ];
  return (
    <div className="space-y-3">
      <PageTitle
        title="Ações"
        subtitle="Fluxo: Contencioso"
        actions={<PrimaryButton>Nova ação</PrimaryButton>}
      />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {columns.map((column) => (
          <div key={column.title} className="rounded-xl bg-gray-100/80 p-2">
            <div className="flex items-center justify-between px-1 pb-2 text-[12px] font-semibold text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${column.dot}`} />
                {column.title}
              </span>
              <span className="rounded-full bg-white px-1.5 text-[11px] text-gray-500">
                {column.cards.length}
              </span>
            </div>
            <div className="space-y-2">
              {column.cards.map(([title, client, due, priority]) => (
                <div
                  key={title}
                  className={`rounded-lg border border-gray-200 border-l-4 bg-white p-2.5 shadow-sm ${priority}`}
                >
                  <div className="text-[12px] font-semibold text-legis-ink">
                    {title}
                  </div>
                  <div className="truncate text-[11px] text-gray-500">
                    {client}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-legis-navy text-[9px] font-bold text-legis-gold-light">
                      AD
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      {due}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AgendaScreen() {
  const days: { day: string; events: [string, string, Tone][] }[] = [
    { day: "Seg", events: [["09h", "Audiência", "blue"]] },
    { day: "Ter", events: [["14h", "Reunião com cliente", "green"]] },
    { day: "Qua", events: [["Dia", "Prazo: contestação", "amber"]] },
    {
      day: "Qui",
      events: [
        ["10h30", "Audiência", "blue"],
        ["16h", "Lembrete: protocolar", "violet"],
      ],
    },
    { day: "Sex", events: [["Dia", "Prazo: recurso", "amber"]] },
  ];
  return (
    <div className="space-y-3">
      <PageTitle
        title="Agenda"
        subtitle="Semana do escritório"
        actions={
          <div className="flex rounded-lg border border-gray-200 bg-white p-1 text-[12px]">
            <span className="px-2.5 py-1 text-gray-500">Dia</span>
            <span className="rounded-md bg-legis-navy px-2.5 py-1 text-neutral-white">
              Semana
            </span>
            <span className="px-2.5 py-1 text-gray-500">Mês</span>
          </div>
        }
      />
      <div className={`${CARD} grid overflow-hidden sm:grid-cols-5`}>
        {days.map(({ day, events }) => (
          <div
            key={day}
            className="min-h-[5.5rem] border-b border-gray-100 p-2 last:border-0 sm:min-h-[13rem] sm:border-b-0 sm:border-r"
          >
            <div className="pb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              {day}
            </div>
            <div className="space-y-1.5">
              {events.map(([time, title, tone]) => (
                <div
                  key={title + time}
                  className={`rounded-md px-2 py-1.5 text-[11px] leading-tight ${TONES[tone]}`}
                >
                  <span className="block font-semibold">{time}</span>
                  {title}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge tone="blue">Audiências</Badge>
        <Badge tone="amber">Prazos cadastrados</Badge>
        <Badge tone="green">Compromissos</Badge>
        <Badge tone="violet">Lembretes</Badge>
      </div>
    </div>
  );
}

function DocumentosScreen() {
  const files: [string, string, Tone, string][] = [
    [
      "Procuração ad judicia.pdf",
      "Cliente Exemplo A",
      "green",
      "Gerado do modelo",
    ],
    [
      "Contrato de honorários.pdf",
      "Cliente Exemplo B",
      "green",
      "Gerado do modelo",
    ],
    ["Petição inicial.docx", "Processo 0000123-45", "gray", "Anexado"],
    ["Comprovante de residência.jpg", "Cliente Exemplo A", "gray", "Anexado"],
  ];
  return (
    <div className="space-y-3">
      <PageTitle
        title="Documentos"
        subtitle="Arquivos do cliente e do processo"
        actions={<PrimaryButton>Enviar arquivo</PrimaryButton>}
      />
      <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
        <div className={`${CARD} divide-y divide-gray-100`}>
          {files.map(([name, owner, tone, status]) => (
            <div key={name} className="flex items-center gap-3 px-3 py-2.5">
              <span className="inline-flex rounded-lg bg-blue-50 p-1.5 text-blue-700">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-medium text-legis-ink">
                  {name}
                </span>
                <span className="block truncate text-[11px] text-gray-500">
                  {owner}
                </span>
              </span>
              <span className="hidden sm:inline-flex">
                <Badge tone={tone}>{status}</Badge>
              </span>
            </div>
          ))}
        </div>
        <div className={`${CARD} space-y-2.5 p-3`}>
          <div className="text-sm font-semibold text-gray-900">
            Gerar a partir do modelo
          </div>
          {[
            ["Modelo", "Procuração"],
            ["Cliente", "Cliente Exemplo C"],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-[11px] text-gray-500">{label}</div>
              <div className="mt-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-[12px] text-gray-800">
                {value}
              </div>
            </div>
          ))}
          <span className="flex justify-center rounded-lg bg-legis-navy px-3 py-2 text-[12px] font-semibold text-neutral-white">
            Gerar documento
          </span>
        </div>
      </div>
    </div>
  );
}

function FinanceiroScreen() {
  return (
    <div className="space-y-3">
      <PageTitle
        title="Financeiro"
        subtitle="Lançamentos do período"
        actions={<PrimaryButton>Novo lançamento</PrimaryButton>}
      />
      <div className="grid grid-cols-3 gap-3">
        <Stat
          icon={ArrowDownCircle}
          tone="bg-blue-600"
          value="R$ 12.300"
          label="A receber"
        />
        <Stat
          icon={TrendingUp}
          tone="bg-emerald-600"
          value="R$ 8.450"
          label="Recebido"
        />
        <Stat
          icon={ArrowUpCircle}
          tone="bg-red-600"
          value="R$ 2.180"
          label="A pagar"
        />
      </div>
      <Table
        head={["Descrição", "Valor", "Vencimento", "Situação"]}
        rows={[
          [
            "Honorários · Cliente Exemplo A",
            "R$ 2.500,00",
            "05/12",
            <Badge key="a" tone="amber">
              A receber
            </Badge>,
          ],
          [
            "Parcela do acordo 1/3",
            "R$ 3.000,00",
            "20/11",
            <Badge key="b" tone="green">
              Recebido
            </Badge>,
          ],
          [
            "Custas processuais",
            "R$ 480,00",
            "08/12",
            <Badge key="c" tone="red">
              A pagar
            </Badge>,
          ],
          [
            "Honorários · Cliente Exemplo B",
            "R$ 1.800,00",
            "15/11",
            <Badge key="d" tone="green">
              Recebido
            </Badge>,
          ],
        ]}
      />
    </div>
  );
}

function AcordosScreen() {
  const parcels: [string, string, string, Tone][] = [
    ["1ª parcela", "R$ 3.000,00", "Recebida", "green"],
    ["2ª parcela", "R$ 3.000,00", "Vence 10/12", "amber"],
    ["3ª parcela", "R$ 3.000,00", "Em aberto", "gray"],
  ];
  return (
    <div className="space-y-3">
      <PageTitle
        title="Acordos"
        subtitle="Parcelas ligadas ao financeiro"
        actions={<PrimaryButton>Novo acordo</PrimaryButton>}
      />
      <div className={`${CARD} p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-legis-ink">
              Acordo · Cliente Exemplo B
            </div>
            <div className="text-[11px] text-gray-500">
              Processo 0000456-78.2025.8.21.0001
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-legis-navy">R$ 9.000,00</div>
            <div className="text-[11px] text-gray-500">em 3 parcelas</div>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-gray-500">
            <span>1 de 3 parcelas recebidas</span>
            <span>33%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full w-1/3 rounded-full bg-emerald-500" />
          </div>
        </div>
        <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-100">
          {parcels.map(([label, value, status, tone]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-[12px]"
            >
              <span className="inline-flex items-center gap-2 text-gray-800">
                {tone === "green" ? (
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="h-4 w-4 rounded-full border-2 border-gray-300" />
                )}
                {label}
              </span>
              <span className="text-gray-600">{value}</span>
              <Badge tone={tone}>{status}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AtendimentoScreen() {
  const steps = ["Contato", "Cliente", "Caso", "Processo"];
  const current = 2;
  return (
    <div className="space-y-3">
      <PageTitle
        title="Novo atendimento"
        subtitle="Do primeiro contato ao processo"
      />
      <div className={`${CARD} p-4`}>
        <div className="flex items-center">
          {steps.map((step, index) => (
            <div
              key={step}
              className={`flex items-center ${index < steps.length - 1 ? "flex-1" : ""}`}
            >
              <span className="flex flex-col items-center gap-1">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold ${
                    index < current
                      ? "bg-emerald-600 text-neutral-white"
                      : index === current
                        ? "bg-legis-navy text-legis-gold-light"
                        : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {index < current ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={`text-[11px] ${index === current ? "font-semibold text-legis-ink" : "text-gray-500"}`}
                >
                  {step}
                </span>
              </span>
              {index < steps.length - 1 ? (
                <span
                  className={`mx-2 mb-4 h-0.5 flex-1 rounded ${index < current ? "bg-emerald-500" : "bg-gray-200"}`}
                />
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ["Cliente", "Cliente Exemplo D"],
            ["Área", "Trabalhista"],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-[11px] text-gray-500">{label}</div>
              <div className="mt-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-[12px] text-gray-800">
                {value}
              </div>
            </div>
          ))}
          <div className="sm:col-span-2">
            <div className="text-[11px] text-gray-500">Relato do caso</div>
            <div className="mt-1 space-y-1.5 rounded-lg border border-gray-200 px-2.5 py-2.5">
              <span className="block h-1.5 w-11/12 rounded bg-gray-200" />
              <span className="block h-1.5 w-4/5 rounded bg-gray-200" />
              <span className="block h-1.5 w-2/3 rounded bg-gray-200" />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <span className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12px] text-gray-700">
            Voltar
          </span>
          <span className="rounded-lg bg-legis-navy px-3 py-1.5 text-[12px] font-semibold text-neutral-white">
            Continuar
          </span>
        </div>
      </div>
    </div>
  );
}

const SCREENS: Record<ModuleId, () => ReactNode> = {
  dashboard: DashboardScreen,
  monitoramento: MonitoringScreen,
  processos: ProcessosScreen,
  clientes: ClientesScreen,
  acoes: AcoesScreen,
  agenda: AgendaScreen,
  documentos: DocumentosScreen,
  financeiro: FinanceiroScreen,
  acordos: AcordosScreen,
  atendimento: AtendimentoScreen,
};

export function ModuleScreen({ id }: { id: ModuleId }) {
  const Screen = SCREENS[id];
  return <Screen />;
}
