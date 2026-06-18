/**
 * Checklists de atendimento por área jurídica (fixos no código — Fase H).
 * Cada área tem um conjunto de perguntas que guiam a triagem da consulta.
 * Áreas sem conjunto próprio usam DEFAULT_CHECKLIST.
 */

import type { ChecklistQuestion } from "@/lib/atendimentos/types";

const DEFAULT_CHECKLIST: ChecklistQuestion[] = [
  {
    id: "resumo_caso",
    label: "Resumo do caso / necessidade",
    type: "textarea",
    help: "Descreva em poucas linhas o que o cliente procura.",
  },
  {
    id: "tem_documentos",
    label: "Cliente trouxe documentos?",
    type: "boolean",
  },
  {
    id: "urgencia",
    label: "Urgência",
    type: "select",
    options: ["Baixa", "Normal", "Alta", "Há prazo correndo"],
  },
  {
    id: "prazo_conhecido",
    label: "Existe prazo/data importante?",
    type: "date",
  },
];

const CHECKLISTS: Record<string, ChecklistQuestion[]> = {
  trabalhista: [
    { id: "empregador", label: "Nome do empregador / empresa", type: "text" },
    {
      id: "vinculo",
      label: "Tipo de vínculo",
      type: "select",
      options: ["CLT", "Sem registro", "PJ", "Autônomo", "Outro"],
    },
    { id: "admissao", label: "Data de admissão", type: "date" },
    { id: "demissao", label: "Data de saída (se houver)", type: "date" },
    { id: "ultimo_salario", label: "Último salário (R$)", type: "number" },
    {
      id: "motivo",
      label: "Motivo da procura",
      type: "select",
      options: [
        "Verbas rescisórias",
        "Horas extras",
        "Assédio moral",
        "Acidente de trabalho",
        "Reconhecimento de vínculo",
        "Outro",
      ],
    },
    { id: "tem_ctps", label: "Possui CTPS / holerites?", type: "boolean" },
    { id: "detalhes", label: "Detalhes do caso", type: "textarea" },
  ],
  familia: [
    {
      id: "demanda",
      label: "Tipo de demanda",
      type: "select",
      options: [
        "Divórcio",
        "Pensão alimentícia",
        "Guarda",
        "Inventário/Sucessão",
        "União estável",
        "Outro",
      ],
    },
    { id: "tem_filhos", label: "Há filhos menores?", type: "boolean" },
    { id: "consensual", label: "É consensual?", type: "boolean" },
    {
      id: "patrimonio",
      label: "Há patrimônio a partilhar?",
      type: "boolean",
    },
    { id: "detalhes", label: "Detalhes do caso", type: "textarea" },
  ],
  criminal: [
    {
      id: "fase",
      label: "Fase do processo",
      type: "select",
      options: [
        "Inquérito",
        "Denúncia recebida",
        "Em julgamento",
        "Recurso",
        "Outra",
      ],
    },
    { id: "preso", label: "Cliente está preso?", type: "boolean" },
    { id: "tem_audiencia", label: "Há audiência marcada?", type: "date" },
    { id: "delegacia_vara", label: "Delegacia / Vara", type: "text" },
    { id: "detalhes", label: "Detalhes do caso", type: "textarea" },
  ],
  penal: [
    {
      id: "fase",
      label: "Fase do processo",
      type: "select",
      options: [
        "Inquérito",
        "Denúncia recebida",
        "Em julgamento",
        "Recurso",
        "Outra",
      ],
    },
    { id: "preso", label: "Cliente está preso?", type: "boolean" },
    { id: "tem_audiencia", label: "Há audiência marcada?", type: "date" },
    { id: "detalhes", label: "Detalhes do caso", type: "textarea" },
  ],
  previdenciario: [
    {
      id: "beneficio",
      label: "Benefício pretendido",
      type: "select",
      options: [
        "Aposentadoria",
        "Auxílio-doença",
        "BPC/LOAS",
        "Pensão por morte",
        "Revisão",
        "Outro",
      ],
    },
    { id: "deu_entrada", label: "Já deu entrada no INSS?", type: "boolean" },
    { id: "foi_negado", label: "Pedido foi negado?", type: "boolean" },
    { id: "detalhes", label: "Detalhes do caso", type: "textarea" },
  ],
};

/** Retorna o checklist da área (ou o padrão se a área não tiver um próprio). */
export function getChecklist(area: string): ChecklistQuestion[] {
  return CHECKLISTS[area] ?? DEFAULT_CHECKLIST;
}
