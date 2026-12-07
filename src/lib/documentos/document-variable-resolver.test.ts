import { describe, expect, it } from "vitest";
import seed from "../../../prisma/seed-document-templates.json";
import {
  BLANK_FILL,
  collectAutoValues,
  composeClientAddress,
  formatDateExtenso,
  renderResolvedContent,
  resolveDocumentVariables,
  type ClientSource,
  type VariableSources,
} from "./document-variable-resolver";
import { EMPTY_OFFICE_IDENTITY, type OfficeIdentity } from "./identidade";
import { DOCUMENT_VARIABLES, extractVariableKeys } from "./variables";

// Dados 100% fictícios.
const NOW = new Date("2026-12-07T15:00:00Z");

const office: OfficeIdentity = {
  name: "Escritório Exemplo Advocacia",
  lawyerName: "Dra. Padrão Exemplo",
  oab: "OAB/SP 111.111",
  cnpj: "11.222.333/0001-81",
  address: "Rua Fictícia, 100",
  city: "Campinas",
  state: "SP",
  phone: "(19) 3000-0000",
  email: "contato@exemplo.invalid",
};

function client(overrides: Partial<ClientSource> = {}): ClientSource {
  return {
    type: "PF",
    name: "Maria Fictícia de Souza",
    cpf: "52998224725",
    cnpj: null,
    rg: "12.345.678-9",
    nationality: "brasileira",
    maritalStatus: "casado",
    profession: "comerciante",
    address: "Rua das Flores",
    number: "10",
    complement: null,
    neighborhood: "Centro",
    city: "Campinas",
    state: "SP",
    zipCode: "13000-000",
    phone: null,
    cellphone: "(19) 99999-0000",
    whatsapp: null,
    email: "maria@exemplo.invalid",
    monthlyIncome: 1800,
    ...overrides,
  };
}

function sources(overrides: Partial<VariableSources> = {}): VariableSources {
  return {
    client: client(),
    process: null,
    fees: null,
    lawyer: {
      name: "Dr. Resp Exemplo",
      oab: "OAB/SP 222.222",
      origin: "processo",
    },
    office,
    ...overrides,
  };
}

describe("collectAutoValues — dados já cadastrados", () => {
  it("cliente, advogado(a), escritório e datas, com a origem de cada um", () => {
    const auto = collectAutoValues(sources(), NOW);
    expect(auto.nome_cliente.value).toBe("Maria Fictícia de Souza");
    expect(auto.cpf.value).toBe("529.982.247-25");
    expect(auto.documento_cliente.value).toBe("529.982.247-25");
    expect(auto.estado_civil.value).toBe("Casado(a)");
    expect(auto.endereco_cliente.value).toBe(
      "Rua das Flores, 10, Centro, Campinas - SP, CEP 13000-000",
    );
    expect(auto.nome_advogado).toMatchObject({
      value: "Dr. Resp Exemplo",
      source: "advogado",
      sourceLabel: "Responsável pelo processo",
    });
    expect(auto.oab.value).toBe("OAB/SP 222.222");
    expect(auto.endereco_escritorio.value).toBe(
      "Rua Fictícia, 100, Campinas - SP",
    );
    expect(auto.local_data.value).toBe("Campinas, 7 de dezembro de 2026");
    expect(auto.data_atual.value).toBe("07/12/2026");
  });

  it("nunca inventa: campo vazio no cadastro não aparece", () => {
    const auto = collectAutoValues(
      sources({
        client: client({ rg: null, profession: "  ", email: null }),
        office: { ...office, city: "", phone: "" },
      }),
      NOW,
    );
    expect(auto.rg).toBeUndefined();
    expect(auto.profissao).toBeUndefined();
    expect(auto.email_cliente).toBeUndefined();
    expect(auto.telefone_escritorio).toBeUndefined();
    // Sem cidade do escritório não há "local, data" (antes saía ", 7 de …").
    expect(auto.local_data).toBeUndefined();
    expect(auto.data_extenso.value).toBe("7 de dezembro de 2026");
  });

  it("endereço sem rua não vira endereço (só cidade/CEP não basta)", () => {
    expect(composeClientAddress(client({ address: null, number: null }))).toBe(
      "",
    );
  });

  it("PJ: documento do cliente é o CNPJ", () => {
    const auto = collectAutoValues(
      sources({
        client: client({ type: "PJ", cpf: null, cnpj: "11222333000181" }),
      }),
      NOW,
    );
    expect(auto.documento_cliente.value).toBe("11.222.333/0001-81");
    expect(auto.cpf).toBeUndefined();
  });

  it("processo: número no formato CNJ, área, vara, comarca e valor", () => {
    const auto = collectAutoValues(
      sources({
        process: {
          processNumber: "00001234520268260100",
          area: "trabalhista",
          court: "1ª Vara do Trabalho",
          district: "Campinas",
          claimValue: 50000,
          opposingParty: "Empresa Fictícia Ltda.",
        },
      }),
      NOW,
    );
    expect(auto.numero_processo.value).toBe("0000123-45.2026.8.26.0100");
    expect(auto.tipo_acao.value).toBe("Trabalhista");
    expect(auto.valor_causa.value).toMatch(/50\.000,00/);
  });

  it("honorários: só com UM honorário inequívoco", () => {
    const fixo = collectAutoValues(
      sources({
        fees: [
          {
            kind: "fixo",
            fixedAmount: 3000,
            percentage: null,
            fixedPaymentPlan: "avista",
          },
        ],
      }),
      NOW,
    );
    expect(fixo.valor_honorarios.value).toMatch(/3\.000,00/);
    expect(fixo.forma_pagamento.value).toBe("à vista");

    const parcelado = collectAutoValues(
      sources({
        fees: [
          {
            kind: "fixo",
            fixedAmount: 3000,
            percentage: null,
            fixedPaymentPlan: "parcelado",
          },
        ],
      }),
      NOW,
    );
    // Parcelado sem as parcelas no cadastro: não dá para escrever a forma.
    expect(parcelado.forma_pagamento).toBeUndefined();

    const pct = collectAutoValues(
      sources({
        fees: [
          {
            kind: "percentual",
            percentage: 30,
            fixedAmount: null,
            fixedPaymentPlan: null,
          },
        ],
      }),
      NOW,
    );
    expect(pct.valor_honorarios.value).toBe("30% sobre o valor da causa");

    const dois = collectAutoValues(
      sources({
        fees: [
          {
            kind: "fixo",
            fixedAmount: 1000,
            percentage: null,
            fixedPaymentPlan: null,
          },
          {
            kind: "percentual",
            percentage: 20,
            fixedAmount: null,
            fixedPaymentPlan: null,
          },
        ],
      }),
      NOW,
    );
    expect(dois.valor_honorarios).toBeUndefined();

    const semPermissao = collectAutoValues(sources({ fees: null }), NOW);
    expect(semPermissao.valor_honorarios).toBeUndefined();
  });

  it("advogado(a) sem OAB não preenche nome sozinho", () => {
    const auto = collectAutoValues(
      sources({ lawyer: { name: "Fulano", oab: "", origin: "cliente" } }),
      NOW,
    );
    expect(auto.nome_advogado).toBeUndefined();
    expect(auto.oab).toBeUndefined();
  });
});

describe("resolveDocumentVariables — obrigatórios, opcionais e emissão", () => {
  const procuracao = (seed as { type: string; content: string }[]).find(
    (t) => t.type === "procuracao",
  )!.content;

  it("modelo da procuração com cadastro completo pode ser emitido", () => {
    const r = resolveDocumentVariables({
      content: procuracao,
      auto: collectAutoValues(sources(), NOW),
      clientType: "PF",
    });
    expect(r.canEmit).toBe(true);
    expect(r.missingRequired).toEqual([]);
    const final = renderResolvedContent(procuracao, r, "final");
    expect(final).not.toMatch(/\{\{/);
    expect(final).toContain("Maria Fictícia de Souza");
  });

  it("obrigatório faltando bloqueia; opcional faltando vira linha em branco", () => {
    const r = resolveDocumentVariables({
      content: "Nome {{nome_cliente}}, RG {{rg}}, OAB {{oab}}.",
      auto: collectAutoValues(
        sources({
          client: client({ rg: null }),
          lawyer: null,
          office: EMPTY_OFFICE_IDENTITY,
        }),
        NOW,
      ),
      clientType: "PF",
    });
    expect(r.canEmit).toBe(false);
    expect(r.missingRequired).toEqual(["oab"]);
    expect(r.missingOptional).toEqual(["rg"]);
    expect(renderResolvedContent("RG {{rg}}", r, "final")).toBe(
      `RG ${BLANK_FILL}`,
    );
    expect(renderResolvedContent("RG {{rg}} {{oab}}", r, "preview")).toBe(
      "RG {{rg}} {{oab}}",
    );
  });

  it("CPF é obrigatório para PF e opcional para PJ (CNPJ ao contrário)", () => {
    const content = "{{cpf}} {{cnpj}}";
    const pf = resolveDocumentVariables({
      content,
      auto: {},
      clientType: "PF",
    });
    expect(pf.missingRequired).toEqual(["cpf"]);
    expect(pf.missingOptional).toEqual(["cnpj"]);
    const pj = resolveDocumentVariables({
      content,
      auto: {},
      clientType: "PJ",
    });
    expect(pj.missingRequired).toEqual(["cnpj"]);
    expect(pj.missingOptional).toEqual(["cpf"]);
  });

  it("valor revisado vale só neste documento e é marcado como manual", () => {
    const r = resolveDocumentVariables({
      content: "{{nome_cliente}}",
      auto: collectAutoValues(sources(), NOW),
      manual: { nome_cliente: "  Maria F. de Souza  " },
      clientType: "PF",
    });
    expect(r.variables[0]).toMatchObject({
      status: "manual",
      value: "Maria F. de Souza",
      autoValue: "Maria Fictícia de Souza",
    });
  });

  it("variável personalizada (fora do catálogo) é obrigatória e manual", () => {
    const r = resolveDocumentVariables({
      content: "Prazo: {{prazo_entrega}}",
      auto: {},
      clientType: "PF",
    });
    expect(r.variables[0]).toMatchObject({
      key: "prazo_entrega",
      category: "personalizada",
      required: true,
      manualOnly: true,
    });
    expect(r.canEmit).toBe(false);
  });

  it("ignora valor digitado para chave fora do modelo e chaves `{{ }}` no texto", () => {
    const r = resolveDocumentVariables({
      content: "{{objeto_servico}}",
      auto: {},
      manual: { objeto_servico: "ação {{oab}}", invasora: "x" },
      clientType: "PF",
    });
    expect(r.values).toEqual({ objeto_servico: "ação oab" });
  });
});

describe("catálogo de variáveis", () => {
  it("toda variável dos modelos padrão está no catálogo", () => {
    const catalog = new Set(DOCUMENT_VARIABLES.map((v) => v.key));
    for (const t of seed as { content: string }[]) {
      for (const key of extractVariableKeys(t.content)) {
        expect(catalog.has(key), key).toBe(true);
      }
    }
  });

  it("toda variável declara obrigatoriedade", () => {
    for (const v of DOCUMENT_VARIABLES) expect(v.requirement).toBeTruthy();
  });
});

describe("datas no fuso do Brasil", () => {
  it("23h30 de Brasília ainda é o mesmo dia (não pula para o dia seguinte em UTC)", () => {
    // 2026-12-08T02:30Z = 7/12 23h30 em São Paulo.
    expect(formatDateExtenso(new Date("2026-12-08T02:30:00Z"))).toBe(
      "7 de dezembro de 2026",
    );
  });
});
