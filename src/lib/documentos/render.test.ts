import { describe, it, expect } from "vitest";
import type { Client, Process } from "@prisma/client";
import {
  replaceVariables,
  buildContext,
  composeClientAddress,
  formatDateExtenso,
} from "./render";

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    id: 1,
    type: "PF",
    name: "João da Silva",
    cpf: "123.456.789-00",
    cnpj: null,
    rg: "1234567890",
    email: "joao@email.com",
    phone: null,
    cellphone: "(54) 99999-9999",
    whatsapp: null,
    birthDate: null,
    gender: null,
    maritalStatus: "casado",
    profession: "Comerciante",
    nationality: "Brasileira",
    company: null,
    companyCnpj: null,
    zipCode: "95020-261",
    address: "Rua Exemplo",
    number: "123",
    complement: null,
    neighborhood: "Centro",
    city: "Caxias do Sul",
    state: "RS",
    country: "Brasil",
    isUnderprivileged: false,
    monthlyIncome: 1800,
    dependents: 0,
    isActive: true,
    notes: null,
    convertedFromBookingId: null,
    convertedFromLeadId: null,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as unknown as Client;
}

function makeProcess(overrides: Partial<Process> = {}): Process {
  return {
    id: 10,
    processNumber: "0000123-45.2026.5.04.0010",
    internalNumber: null,
    clientId: 1,
    area: "trabalhista",
    court: "1ª Vara do Trabalho",
    district: "Caxias do Sul",
    status: "em_andamento",
    priority: "normal",
    claimValue: 50000,
    opposingParty: "Empresa XYZ Ltda.",
    responsibleLawyerId: null,
    description: null,
    notes: null,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as unknown as Process;
}

describe("replaceVariables", () => {
  it("substitui as variáveis presentes", () => {
    const out = replaceVariables("Olá {{nome_cliente}}, CPF {{cpf}}.", {
      nome_cliente: "Maria",
      cpf: "111",
    });
    expect(out).toBe("Olá Maria, CPF 111.");
  });

  it("mantém a variável quando não há valor", () => {
    const out = replaceVariables("Vara: {{vara}}.", { vara: "" });
    expect(out).toBe("Vara: {{vara}}.");
  });

  it("aceita espaços dentro das chaves", () => {
    const out = replaceVariables("{{ nome_cliente }}", {
      nome_cliente: "Ana",
    });
    expect(out).toBe("Ana");
  });
});

describe("composeClientAddress", () => {
  it("monta o endereço omitindo partes vazias", () => {
    const addr = composeClientAddress(makeClient());
    expect(addr).toContain("Rua Exemplo, 123");
    expect(addr).toContain("Centro");
    expect(addr).toContain("Caxias do Sul - RS");
    expect(addr).toContain("CEP 95020-261");
  });
});

describe("buildContext", () => {
  it("mapeia dados do cliente, processo e escritório", () => {
    const ctx = buildContext(makeClient(), makeProcess());
    expect(ctx.nome_cliente).toBe("João da Silva");
    expect(ctx.estado_civil).toBe("Casado(a)"); // labelizado
    expect(ctx.renda_mensal).toContain("1.800");
    expect(ctx.numero_processo).toBe("0000123-45.2026.5.04.0010");
    expect(ctx.tipo_acao).toBe("Trabalhista"); // área labelizada
    expect(ctx.valor_causa).toContain("50.000");
    // DECOUPLE-DOC-01 — OFFICE (src/lib/documentos/office.ts) não tem mais
    // fallback para a identidade da Karine Paulino: sem OFFICE_NAME/OFFICE_OAB
    // configurados no ambiente, o contexto vem vazio (ver office.test.ts para
    // o caso configurado) — nunca a identidade de uma pessoa específica.
    expect(ctx.nome_escritorio).toBe("");
    expect(ctx.oab).toBe("");
  });

  it("deixa campos de processo vazios quando não há processo", () => {
    const ctx = buildContext(makeClient(), null);
    expect(ctx.numero_processo).toBe("");
    expect(ctx.valor_causa).toBe("");
    expect(ctx.nome_cliente).toBe("João da Silva");
  });

  it("gera contexto que resolve um modelo completo", () => {
    const ctx = buildContext(makeClient(), makeProcess());
    const out = replaceVariables(
      "{{nome_cliente}}, {{nacionalidade}}, {{estado_civil}} — proc. {{numero_processo}}",
      ctx,
    );
    expect(out).toBe(
      "João da Silva, Brasileira, Casado(a) — proc. 0000123-45.2026.5.04.0010",
    );
  });
});

describe("formatDateExtenso", () => {
  it("formata a data por extenso em pt-BR", () => {
    expect(formatDateExtenso(new Date(2026, 5, 18))).toBe(
      "18 de junho de 2026",
    );
  });
});
