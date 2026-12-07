/**
 * Catálogo de variáveis disponíveis para os modelos de documento.
 * As variáveis são escritas no conteúdo como `{{chave}}` e resolvidas pelo
 * resolvedor central (`document-variable-resolver.ts`), no servidor e na
 * prévia. Cada uma diz se é obrigatória ou opcional (ver
 * `VariableRequirement`); chave fora do catálogo (modelo personalizado) é
 * tratada como obrigatória e de preenchimento manual.
 * Catálogo documentado em docs/legispro/DOCUMENTOS-GERADOR.md.
 */

import type { DocumentVariable, VariableCategory } from "./types";

export const DOCUMENT_VARIABLES: DocumentVariable[] = [
  // ---- Cliente ----
  {
    key: "nome_cliente",
    label: "Nome do cliente",
    description: "Nome completo (PF) ou razão social (PJ)",
    category: "cliente",
    example: "João da Silva",
    requirement: "required",
  },
  {
    key: "cpf",
    label: "CPF",
    description: "CPF do cliente (PF)",
    category: "cliente",
    example: "123.456.789-00",
    requirement: "required_pf",
  },
  {
    key: "cnpj",
    label: "CNPJ",
    description: "CNPJ do cliente (PJ)",
    category: "cliente",
    example: "12.345.678/0001-90",
    requirement: "required_pj",
  },
  {
    key: "documento_cliente",
    label: "CPF/CNPJ do cliente",
    description:
      "CPF (pessoa física) ou CNPJ (pessoa jurídica), conforme o cadastro",
    category: "cliente",
    example: "123.456.789-00",
    requirement: "required",
  },
  {
    key: "rg",
    label: "RG",
    description: "RG do cliente",
    category: "cliente",
    example: "1234567890",
    requirement: "optional",
  },
  {
    key: "nacionalidade",
    label: "Nacionalidade",
    description: "Nacionalidade do cliente",
    category: "cliente",
    example: "Brasileira",
    requirement: "optional",
  },
  {
    key: "estado_civil",
    label: "Estado civil",
    description: "Estado civil do cliente",
    category: "cliente",
    example: "Casado(a)",
    requirement: "optional",
  },
  {
    key: "profissao",
    label: "Profissão",
    description: "Profissão do cliente",
    category: "cliente",
    example: "Comerciante",
    requirement: "optional",
  },
  {
    key: "endereco_cliente",
    label: "Endereço do cliente",
    description: "Endereço completo do cliente",
    category: "cliente",
    example: "Rua Exemplo, 123 - Centro, Caxias do Sul - RS",
    requirement: "required",
  },
  {
    key: "telefone_cliente",
    label: "Telefone do cliente",
    description: "Telefone/WhatsApp de contato do cliente",
    category: "cliente",
    example: "(54) 99999-9999",
    requirement: "optional",
  },
  {
    key: "email_cliente",
    label: "E-mail do cliente",
    description: "E-mail de contato do cliente",
    category: "cliente",
    example: "cliente@email.com",
    requirement: "optional",
  },
  {
    key: "renda_mensal",
    label: "Renda mensal",
    description: "Renda mensal declarada (para hipossuficiência)",
    category: "cliente",
    example: "R$ 1.800,00",
    requirement: "optional",
  },

  // ---- Processo ----
  {
    key: "numero_processo",
    label: "Número do processo",
    description: "Número CNJ do processo",
    category: "processo",
    example: "0000123-45.2026.8.21.0010",
    requirement: "required",
  },
  {
    key: "tipo_acao",
    label: "Tipo de ação / área",
    description: "Área jurídica do processo",
    category: "processo",
    example: "Trabalhista",
    requirement: "required",
  },
  {
    key: "vara",
    label: "Vara / tribunal",
    description: "Vara responsável pelo processo",
    category: "processo",
    example: "1ª Vara do Trabalho",
    requirement: "required",
  },
  {
    key: "comarca",
    label: "Comarca",
    description: "Comarca do processo",
    category: "processo",
    example: "Caxias do Sul",
    requirement: "required",
  },
  {
    key: "valor_causa",
    label: "Valor da causa",
    description: "Valor da causa do processo",
    category: "processo",
    example: "R$ 50.000,00",
    requirement: "required",
  },
  {
    key: "parte_contraria",
    label: "Parte contrária",
    description: "Parte contrária no processo",
    category: "processo",
    example: "Empresa XYZ Ltda.",
    requirement: "required",
  },
  {
    key: "objeto_servico",
    label: "Objeto do serviço",
    description:
      "Descrição da demanda/serviço contratado (preenchimento manual)",
    category: "processo",
    example: "reclamatória trabalhista para reconhecimento de vínculo",
    requirement: "required",
    manualOnly: true,
  },
  {
    key: "valor_honorarios",
    label: "Valor dos honorários",
    description:
      "Honorários contratuais do processo (quando há um único, fixo ou percentual); senão, preenchimento manual",
    category: "honorarios",
    example: "R$ 3.000,00 (três mil reais)",
    requirement: "required",
  },
  {
    key: "forma_pagamento",
    label: "Forma de pagamento",
    description:
      "Condições/parcelamento dos honorários (à vista vem do cadastro; parcelado, preenchimento manual)",
    category: "honorarios",
    example: "em 3 parcelas mensais de R$ 1.000,00",
    requirement: "required",
  },

  // ---- Escritório / advogada ----
  {
    key: "nome_escritorio",
    label: "Nome do escritório",
    description: "Razão social do escritório",
    category: "escritorio",
    example: "Nome do Escritório de Advocacia",
    requirement: "required",
  },
  {
    key: "nome_advogado",
    label: "Nome do(a) advogado(a)",
    description:
      "Escolhido(a) no gerador; senão, responsável pelo processo, pelo cliente ou o padrão do escritório",
    category: "advogado",
    example: "Nome do(a) advogado(a) responsável",
    requirement: "required",
  },
  {
    key: "oab",
    label: "OAB",
    description:
      "Inscrição na OAB do(a) mesmo(a) advogado(a) de {{nome_advogado}}",
    category: "advogado",
    example: "OAB/UF 000.000",
    requirement: "required",
  },
  {
    key: "cnpj_escritorio",
    label: "CNPJ do escritório",
    description: "CNPJ do escritório",
    category: "escritorio",
    example: "00.000.000/0001-00",
    requirement: "optional",
  },
  {
    key: "endereco_escritorio",
    label: "Endereço do escritório",
    description: "Endereço completo do escritório",
    category: "escritorio",
    example: "Endereço completo do escritório",
    requirement: "required",
  },
  {
    key: "telefone_escritorio",
    label: "Telefone do escritório",
    description: "Telefone de contato do escritório",
    category: "escritorio",
    example: "(00) 00000-0000",
    requirement: "optional",
  },
  {
    key: "email_escritorio",
    label: "E-mail do escritório",
    description: "E-mail de contato do escritório",
    category: "escritorio",
    example: "contato@escritorio.com.br",
    requirement: "optional",
  },
  {
    key: "cidade_foro",
    label: "Cidade/UF do foro",
    description:
      "Cidade e UF do escritório, usadas como foro de eleição — revise se o foro for outro",
    category: "escritorio",
    example: "Cidade - UF",
    requirement: "required",
  },

  // ---- Sistema ----
  {
    key: "data_atual",
    label: "Data atual",
    description: "Data de hoje (DD/MM/AAAA)",
    category: "sistema",
    example: "18/06/2026",
    requirement: "required",
  },
  {
    key: "data_extenso",
    label: "Data por extenso",
    description: "Data de hoje por extenso",
    category: "sistema",
    example: "18 de junho de 2026",
    requirement: "required",
  },
  {
    key: "local_data",
    label: "Local e data",
    description:
      "Cidade do escritório e data por extenso (para fecho/assinatura)",
    category: "sistema",
    example: "Caxias do Sul, 18 de junho de 2026",
    requirement: "required",
  },
];

/** Variáveis filtradas por categoria. */
export function getVariablesByCategory(
  category: VariableCategory,
): DocumentVariable[] {
  return DOCUMENT_VARIABLES.filter((v) => v.category === category);
}

/** Ordem de exibição das categorias na UI. */
export const VARIABLE_CATEGORY_ORDER: VariableCategory[] = [
  "cliente",
  "processo",
  "honorarios",
  "advogado",
  "escritorio",
  "sistema",
];

export const VARIABLE_CATEGORY_LABELS: Record<VariableCategory, string> = {
  cliente: "Cliente",
  processo: "Processo",
  honorarios: "Contrato e honorários",
  advogado: "Advogado(a)",
  escritorio: "Escritório",
  sistema: "Datas",
};

/** Busca a definição de uma variável pela chave. */
export function getVariableByKey(key: string): DocumentVariable | undefined {
  return DOCUMENT_VARIABLES.find((v) => v.key === key);
}

/** Extrai as chaves `{{var}}` presentes em um texto (deduplicadas, em ordem). */
export function extractVariableKeys(text: string): string[] {
  const seen = new Set<string>();
  const regex = /\{\{\s*(\w+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    seen.add(match[1]);
  }
  return [...seen];
}
