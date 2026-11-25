export type MeuDiaTone = "urgente" | "alta" | "normal";

export interface MeuDiaItem {
  id: string;
  label: string;
  detail: string;
  href: string;
  tone: MeuDiaTone;
}

export interface MeuDiaInput {
  prazosVencidos: number;
  audienciasHoje: number;
  lembretesVencidos: number;
  recebimentoVencido: number;
  protocolosPendentes: number;
  prazosVencidosHref: string;
  audienciasHojeHref: string;
  lembretesHref: string;
  recebimentosHref: string;
  protocolosHref: string;
}

const TONE_RANK: Record<MeuDiaTone, number> = {
  urgente: 0,
  alta: 1,
  normal: 2,
};

function quantidade(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

/** Atalhos do dia, só quando o número é maior que zero, do mais urgente ao resto. */
export function buildMeuDia(input: MeuDiaInput): MeuDiaItem[] {
  const items: MeuDiaItem[] = [];
  if (input.prazosVencidos > 0) {
    items.push({
      id: "prazos",
      label: "Revisar prazos vencidos",
      detail: quantidade(input.prazosVencidos, "prazo", "prazos"),
      href: input.prazosVencidosHref,
      tone: "urgente",
    });
  }
  if (input.lembretesVencidos > 0) {
    items.push({
      id: "lembretes",
      label: "Verificar lembretes vencidos",
      detail: quantidade(input.lembretesVencidos, "lembrete", "lembretes"),
      href: input.lembretesHref,
      tone: "alta",
    });
  }
  if (input.recebimentoVencido > 0) {
    items.push({
      id: "recebimentos",
      label: "Verificar recebimentos vencidos",
      detail: "Há valor em aberto vencido",
      href: input.recebimentosHref,
      tone: "alta",
    });
  }
  if (input.audienciasHoje > 0) {
    items.push({
      id: "audiencias",
      label: "Audiências de hoje",
      detail: quantidade(input.audienciasHoje, "audiência", "audiências"),
      href: input.audienciasHojeHref,
      tone: "alta",
    });
  }
  if (input.protocolosPendentes > 0) {
    items.push({
      id: "protocolos",
      label: "Conferir protocolos pendentes",
      detail: quantidade(
        input.protocolosPendentes,
        "pré-processo",
        "pré-processos",
      ),
      href: input.protocolosHref,
      tone: "normal",
    });
  }
  return items.sort(
    (a, b) =>
      TONE_RANK[a.tone] - TONE_RANK[b.tone] || a.label.localeCompare(b.label),
  );
}
