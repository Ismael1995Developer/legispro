/**
 * Catálogo de variáveis disponíveis para os modelos de documento.
 * Portado do `erp-juridico` (`lib/document-variables.ts`) e adaptado ao schema
 * do site (Client/Process) + dados do escritório (single-office). As variáveis
 * são escritas no conteúdo como `{{chave}}` e resolvidas em `render.ts`.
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
  },
  {
    key: "cpf",
    label: "CPF",
    description: "CPF do cliente (PF)",
    category: "cliente",
    example: "123.456.789-00",
  },
  {
    key: "cnpj",
    label: "CNPJ",
    description: "CNPJ do cliente (PJ)",
    category: "cliente",
    example: "12.345.678/0001-90",
  },
  {
    key: "rg",
    label: "RG",
    description: "RG do cliente",
    category: "cliente",
    example: "1234567890",
  },
  {
    key: "nacionalidade",
    label: "Nacionalidade",
    description: "Nacionalidade do cliente",
    category: "cliente",
    example: "Brasileira",
  },
  {
    key: "estado_civil",
    label: "Estado civil",
    description: "Estado civil do cliente",
    category: "cliente",
    example: "Casado(a)",
  },
  {
    key: "profissao",
    label: "Profissão",
    description: "Profissão do cliente",
    category: "cliente",
    example: "Comerciante",
  },
  {
    key: "endereco_cliente",
    label: "Endereço do cliente",
    description: "Endereço completo do cliente",
    category: "cliente",
    example: "Rua Exemplo, 123 - Centro, Caxias do Sul - RS",
  },
  {
    key: "telefone_cliente",
    label: "Telefone do cliente",
    description: "Telefone/WhatsApp de contato do cliente",
    category: "cliente",
    example: "(54) 99999-9999",
  },
  {
    key: "email_cliente",
    label: "E-mail do cliente",
    description: "E-mail de contato do cliente",
    category: "cliente",
    example: "cliente@email.com",
  },
  {
    key: "renda_mensal",
    label: "Renda mensal",
    description: "Renda mensal declarada (para hipossuficiência)",
    category: "cliente",
    example: "R$ 1.800,00",
  },

  // ---- Processo ----
  {
    key: "numero_processo",
    label: "Número do processo",
    description: "Número CNJ do processo",
    category: "processo",
    example: "0000123-45.2026.8.21.0010",
  },
  {
    key: "tipo_acao",
    label: "Tipo de ação / área",
    description: "Área jurídica do processo",
    category: "processo",
    example: "Trabalhista",
  },
  {
    key: "vara",
    label: "Vara / tribunal",
    description: "Vara responsável pelo processo",
    category: "processo",
    example: "1ª Vara do Trabalho",
  },
  {
    key: "comarca",
    label: "Comarca",
    description: "Comarca do processo",
    category: "processo",
    example: "Caxias do Sul",
  },
  {
    key: "valor_causa",
    label: "Valor da causa",
    description: "Valor da causa do processo",
    category: "processo",
    example: "R$ 50.000,00",
  },
  {
    key: "parte_contraria",
    label: "Parte contrária",
    description: "Parte contrária no processo",
    category: "processo",
    example: "Empresa XYZ Ltda.",
  },
  {
    key: "objeto_servico",
    label: "Objeto do serviço",
    description:
      "Descrição da demanda/serviço contratado (preenchimento manual)",
    category: "processo",
    example: "reclamatória trabalhista para reconhecimento de vínculo",
  },
  {
    key: "valor_honorarios",
    label: "Valor dos honorários",
    description: "Valor dos honorários contratados (preenchimento manual)",
    category: "processo",
    example: "R$ 3.000,00 (três mil reais)",
  },
  {
    key: "forma_pagamento",
    label: "Forma de pagamento",
    description: "Condições/parcelamento dos honorários (preenchimento manual)",
    category: "processo",
    example: "em 3 parcelas mensais de R$ 1.000,00",
  },

  // ---- Escritório / advogada ----
  {
    key: "nome_escritorio",
    label: "Nome do escritório",
    description: "Razão social do escritório",
    category: "escritorio",
    example: "Nome do Escritório de Advocacia",
  },
  {
    key: "nome_advogado",
    label: "Nome da advogada",
    description: "Advogada responsável",
    category: "escritorio",
    example: "Nome do(a) advogado(a) responsável",
  },
  {
    key: "oab",
    label: "OAB",
    description: "Inscrição na OAB",
    category: "escritorio",
    example: "OAB/UF 000.000",
  },
  {
    key: "cnpj_escritorio",
    label: "CNPJ do escritório",
    description: "CNPJ do escritório",
    category: "escritorio",
    example: "00.000.000/0001-00",
  },
  {
    key: "endereco_escritorio",
    label: "Endereço do escritório",
    description: "Endereço completo do escritório",
    category: "escritorio",
    example: "Endereço completo do escritório",
  },
  {
    key: "telefone_escritorio",
    label: "Telefone do escritório",
    description: "Telefone de contato do escritório",
    category: "escritorio",
    example: "(00) 00000-0000",
  },
  {
    key: "email_escritorio",
    label: "E-mail do escritório",
    description: "E-mail de contato do escritório",
    category: "escritorio",
    example: "contato@escritorio.com.br",
  },
  {
    key: "cidade_foro",
    label: "Cidade/UF do foro",
    description: "Cidade e UF do foro de eleição (usado em fechos/assinaturas)",
    category: "escritorio",
    example: "Cidade - UF",
  },

  // ---- Sistema ----
  {
    key: "data_atual",
    label: "Data atual",
    description: "Data de hoje (DD/MM/AAAA)",
    category: "sistema",
    example: "18/06/2026",
  },
  {
    key: "data_extenso",
    label: "Data por extenso",
    description: "Data de hoje por extenso",
    category: "sistema",
    example: "18 de junho de 2026",
  },
  {
    key: "local_data",
    label: "Local e data",
    description: "Cidade e data por extenso (para fecho/assinatura)",
    category: "sistema",
    example: "Caxias do Sul, 18 de junho de 2026",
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
  "escritorio",
  "sistema",
];

export const VARIABLE_CATEGORY_LABELS: Record<VariableCategory, string> = {
  cliente: "Cliente",
  processo: "Processo",
  escritorio: "Escritório",
  sistema: "Sistema",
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
