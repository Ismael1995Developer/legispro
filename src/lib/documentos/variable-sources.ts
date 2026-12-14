/**
 * Busca, no banco, os dados que alimentam o resolvedor de variáveis
 * (`document-variable-resolver.ts`), SEMPRE dentro do tenant da sessão e
 * respeitando o escopo de quem pede:
 *
 * - cliente: precisa estar no escopo de `clients:VIEW` da pessoa;
 * - processo: no escopo de `processes:VIEW` e do MESMO cliente;
 * - honorários: só com processo autorizado (mesma permissão da tela de
 *   honorários, `processes:VIEW`);
 * - advogado(a): OAB cadastrada no escritório ou membro ativo com OAB
 *   (ver `listLawyerOptions`).
 *
 * Registro de outro escritório vira 404 (nunca 403): não confirma que o id
 * existe (MULTITENANCY_SECURITY.md).
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { prisma } from "@/lib/prisma";
import { decimalToNumberOrNull } from "@/lib/money";
import {
  isRecordInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import type { PermissionScope } from "@/lib/permissions/catalog";
import type {
  ClientSource,
  FeeSource,
  LawyerSource,
  ProcessSource,
  VariableSources,
} from "./document-variable-resolver";
import { formatOab, type OfficeIdentity } from "./identidade";

function httpError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status });
}

export interface ScopeGrant {
  scope: PermissionScope;
  scopeCtx: ScopeContext;
}

export interface LawyerOption {
  /**
   * `usuario:<id>` (OAB no perfil de um membro) ou `oab:<id>` (OAB
   * cadastrada em Configurações → OABs e publicações). Nome e OAB de uma
   * opção vêm sempre do MESMO cadastro.
   */
  key: string;
  /** Membro do escritório por trás da opção, quando houver. */
  userId: number | null;
  name: string;
  oab: string;
}

/**
 * Advogados(as) que podem assinar pelo escritório:
 *
 * - OABs cadastradas no escritório (Configurações → OABs e publicações):
 *   com o nome do membro vinculado ou, sem vínculo, com o nome informado no
 *   cadastro. OAB vinculada a quem não é mais membro ativo fica de fora; sem
 *   nome, também (nunca uma OAB sem a pessoa).
 * - Membros ativos com OAB no próprio perfil, se essa OAB ainda não apareceu.
 *
 * Um escritório com vários profissionais escolhe quem assina no gerador.
 */
export async function listLawyerOptions(
  tenantId: string,
): Promise<LawyerOption[]> {
  const [members, registered] = await Promise.all([
    prisma.tenantMembership.findMany({
      where: { tenantId, active: true, user: { active: true, ...HUMAN_ONLY } },
      select: {
        user: {
          select: { id: true, name: true, oabNumber: true, oabState: true },
        },
      },
    }),
    prisma.monitoredOab.findMany({
      where: { tenantId },
      orderBy: { id: "asc" },
      select: { id: true, uf: true, number: true, label: true, userId: true },
    }),
  ]);
  const activeNames = new Map(
    members.map(({ user }) => [user.id, user.name.trim()]),
  );

  const options: LawyerOption[] = [];
  const seen = new Set<string>();
  const add = (option: LawyerOption) => {
    if (!option.oab || !option.name || seen.has(option.oab)) return;
    seen.add(option.oab);
    options.push(option);
  };

  for (const row of registered) {
    if (row.userId !== null && !activeNames.has(row.userId)) continue;
    add({
      key: `oab:${row.id}`,
      userId: row.userId,
      name:
        row.userId !== null
          ? (activeNames.get(row.userId) ?? "")
          : (row.label ?? "").trim(),
      oab: formatOab(row.uf, row.number),
    });
  }
  for (const { user } of members) {
    add({
      key: `usuario:${user.id}`,
      userId: user.id,
      name: user.name.trim(),
      oab: formatOab(user.oabState, user.oabNumber),
    });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export interface LoadSourcesInput {
  tenantId: string;
  /** Sem cliente (prévia antes da escolha): só escritório, advogado e datas. */
  clientId: number | null;
  processId?: number | null;
  /** Chave de `LawyerOption` escolhida no gerador. */
  lawyerKey?: string | null;
  office: OfficeIdentity;
  /** `null` só quando não há cliente na requisição. */
  clients: ScopeGrant | null;
  /** `null` = a pessoa não pode ver processos (nem honorários). */
  processes: ScopeGrant | null;
}

export interface LoadedSources {
  sources: VariableSources;
  clientType: "PF" | "PJ" | null;
  clientName: string;
  processId: number | null;
  lawyers: LawyerOption[];
}

export async function loadVariableSources(
  input: LoadSourcesInput,
): Promise<LoadedSources> {
  const client = input.clientId
    ? await prisma.client.findFirst({
        where: { id: input.clientId, tenantId: input.tenantId },
      })
    : null;
  if (input.clientId && !client) {
    throw httpError("Cliente não encontrado.", 404);
  }
  if (
    client &&
    (!input.clients ||
      !isRecordInScope(input.clients.scope, client, input.clients.scopeCtx))
  ) {
    throw httpError("Você não tem permissão sobre este cliente.", 403);
  }

  let process: Awaited<ReturnType<typeof prisma.process.findFirst>> = null;
  let fees: FeeSource[] | null = null;
  if (input.processId) {
    if (!client) throw httpError("Escolha o cliente do processo.", 400);
    if (!input.processes) {
      throw httpError("Você não tem permissão para ver processos.", 403);
    }
    process = await prisma.process.findFirst({
      where: { id: input.processId, tenantId: input.tenantId },
    });
    if (!process) throw httpError("Processo não encontrado.", 404);
    if (process.clientId !== client.id) {
      throw httpError("O processo não pertence ao cliente.", 400);
    }
    if (
      !isRecordInScope(input.processes.scope, process, input.processes.scopeCtx)
    ) {
      throw httpError("Você não tem permissão sobre este processo.", 403);
    }
    const rows = await prisma.feeConfiguration.findMany({
      where: { processId: process.id, active: true },
      select: {
        kind: true,
        percentage: true,
        fixedAmount: true,
        fixedPaymentPlan: true,
      },
    });
    fees = rows.map((f) => ({
      kind: f.kind,
      percentage: decimalToNumberOrNull(f.percentage),
      fixedAmount: decimalToNumberOrNull(f.fixedAmount),
      fixedPaymentPlan: f.fixedPaymentPlan,
    }));
  }

  const lawyers = await listLawyerOptions(input.tenantId);
  const byUser = (userId: number | null | undefined) =>
    userId ? lawyers.find((l) => l.userId === userId) : undefined;
  let lawyer: LawyerSource | null = null;
  if (input.lawyerKey) {
    const chosen = lawyers.find((l) => l.key === input.lawyerKey);
    if (!chosen) {
      throw httpError(
        "Advogado(a) inválido(a): escolha alguém do escritório com OAB.",
        400,
      );
    }
    lawyer = { name: chosen.name, oab: chosen.oab, origin: "selecionado" };
  } else {
    const fromProcess = byUser(process?.responsibleLawyerId);
    const fromClient = byUser(client?.responsibleLawyerId);
    if (fromProcess) {
      lawyer = { ...pick(fromProcess), origin: "processo" };
    } else if (fromClient) {
      lawyer = { ...pick(fromClient), origin: "cliente" };
    } else if (input.office.lawyerName && input.office.oab) {
      lawyer = {
        name: input.office.lawyerName,
        oab: input.office.oab,
        origin: "escritorio",
      };
    }
  }

  const clientSource: ClientSource | null = client && {
    type: client.type === "PJ" ? "PJ" : "PF",
    name: client.name,
    cpf: client.cpf,
    cnpj: client.cnpj,
    rg: client.rg,
    nationality: client.nationality,
    maritalStatus: client.maritalStatus,
    profession: client.profession,
    address: client.address,
    number: client.number,
    complement: client.complement,
    neighborhood: client.neighborhood,
    city: client.city,
    state: client.state,
    zipCode: client.zipCode,
    phone: client.phone,
    cellphone: client.cellphone,
    whatsapp: client.whatsapp,
    email: client.email,
    monthlyIncome: client.monthlyIncome,
  };
  const processSource: ProcessSource | null = process
    ? {
        processNumber: process.processNumber,
        area: process.area,
        court: process.court,
        district: process.district,
        claimValue: decimalToNumberOrNull(process.claimValue),
        opposingParty: process.opposingParty,
      }
    : null;

  return {
    sources: {
      client: clientSource,
      process: processSource,
      fees,
      lawyer,
      office: input.office,
    },
    clientType: clientSource?.type ?? null,
    clientName: client?.name ?? "",
    processId: process?.id ?? null,
    lawyers,
  };
}

function pick(o: LawyerOption) {
  return { name: o.name, oab: o.oab };
}
