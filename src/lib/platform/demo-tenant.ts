/**
 * Provisão do escritório de DEMONSTRAÇÃO dos afiliados (Feature-047.5).
 *
 * Seguro para produção:
 * - escritório PRÓPRIO: se o slug já pertence a um escritório com qualquer
 *   membro que não seja o visitante da demonstração, recusa sem tocar em nada
 *   (`NOT_A_DEMO_TENANT`);
 * - reaproveita `provisionTenant` (unidade, fluxos do Kanban, cargo de
 *   administrador), com todos os módulos ligados para a demonstração mostrar o
 *   produto inteiro;
 * - o visitante tem e-mail `.invalid` e senha aleatória descartada: ninguém
 *   entra com senha; só pelo token de demonstração, somente leitura;
 * - só dados FICTÍCIOS, marcados com `externalCode` `demo-…` (único por
 *   escritório): rodar de novo não duplica nada.
 */
import type { PrismaClient } from "@prisma/client";
import { MODULE_KEYS } from "@/lib/modules/catalog";
import { demoViewerEmail } from "./demo-config";
import { provisionTenant } from "./provision-tenant";

const DAY_MS = 24 * 60 * 60 * 1000;

export type ProvisionDemoTenantResult =
  | {
      status: "PROVISIONED";
      tenantId: string;
      tenantCreated: boolean;
      sampleDataCreated: boolean;
    }
  | { status: "NOT_A_DEMO_TENANT" | "SLUG_TAKEN" | "OWNER_EMAIL_CONFLICT" };

const CLIENTES = [
  {
    n: 1,
    type: "PF",
    name: "Mariana Exemplo Duarte",
    city: "Porto Alegre",
    state: "RS",
  },
  {
    n: 2,
    type: "PF",
    name: "Rafael Fictício Moreira",
    city: "Canoas",
    state: "RS",
  },
  {
    n: 3,
    type: "PJ",
    name: "Padaria Modelo Ltda.",
    city: "Novo Hamburgo",
    state: "RS",
  },
  {
    n: 4,
    type: "PF",
    name: "Helena Demonstração Lima",
    city: "São Leopoldo",
    state: "RS",
  },
  {
    n: 5,
    type: "PJ",
    name: "Transportes Amostra S.A.",
    city: "Caxias do Sul",
    state: "RS",
  },
  {
    n: 6,
    type: "PF",
    name: "Jorge Simulado Pereira",
    city: "Gravataí",
    state: "RS",
  },
] as const;

const PROCESSOS = [
  {
    n: 1,
    cliente: 1,
    area: "familia",
    status: "em_andamento",
    priority: "alta",
    court: "2ª Vara de Família",
    opposing: "Parte Contrária Exemplo",
    value: 45000,
    desc: "Ação de alimentos com pedido de tutela de urgência.",
  },
  {
    n: 2,
    cliente: 2,
    area: "trabalhista",
    status: "em_andamento",
    priority: "normal",
    court: "4ª Vara do Trabalho",
    opposing: "Empresa Fictícia Ltda.",
    value: 82000,
    desc: "Reclamatória trabalhista: horas extras e adicional noturno.",
  },
  {
    n: 3,
    cliente: 3,
    area: "empresarial",
    status: "em_andamento",
    priority: "normal",
    court: "1ª Vara Cível",
    opposing: "Fornecedor Exemplo S.A.",
    value: 120000,
    desc: "Cobrança de contrato de fornecimento.",
  },
  {
    n: 4,
    cliente: 4,
    area: "previdenciario",
    status: "pre_protocolo",
    priority: "urgente",
    court: "Juizado Especial Federal",
    opposing: "Instituto (exemplo)",
    value: 36000,
    desc: "Concessão de aposentadoria por incapacidade.",
  },
  {
    n: 5,
    cliente: 5,
    area: "civil",
    status: "suspenso",
    priority: "baixa",
    court: "3ª Vara Cível",
    opposing: "Seguradora Amostra",
    value: 250000,
    desc: "Indenização por sinistro de frota.",
  },
  {
    n: 6,
    cliente: 6,
    area: "civil",
    status: "finalizado",
    priority: "normal",
    court: "Juizado Especial Cível",
    opposing: "Loja Exemplo",
    value: 8000,
    desc: "Danos morais por negativação indevida — acordo homologado.",
  },
] as const;

export async function provisionDemoTenant(
  prisma: PrismaClient,
  input: { slug: string; name?: string; now?: Date },
): Promise<ProvisionDemoTenantResult> {
  const now = input.now ?? new Date();
  const email = demoViewerEmail(input.slug);

  const existing = await prisma.tenant.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });
  if (existing) {
    const outsider = await prisma.tenantMembership.findFirst({
      where: { tenantId: existing.id, user: { email: { not: email } } },
      select: { id: true },
    });
    // Cliente que não é da demonstração (inclusive sem `externalCode`: o
    // `NOT` sozinho descartaria as linhas nulas) também denuncia escritório real.
    const realClient = await prisma.client.findFirst({
      where: {
        tenantId: existing.id,
        OR: [
          { externalCode: null },
          { NOT: { externalCode: { startsWith: "demo-" } } },
        ],
      },
      select: { id: true },
    });
    if (outsider || realClient) return { status: "NOT_A_DEMO_TENANT" };
  }

  const provisioned = await provisionTenant(prisma, {
    slug: input.slug,
    name: input.name ?? "Escritório de Demonstração",
    modules: [...MODULE_KEYS],
    owner: { name: "Visitante da demonstração", email },
  });
  if (provisioned.status !== "PROVISIONED") return provisioned;
  const tenantId = provisioned.tenantId;

  // O visitante nunca troca senha (nem consegue: a sessão é somente leitura);
  // sem isto o painel o mandaria para a troca de senha e travaria a demo.
  const viewer = await prisma.user.update({
    where: { email },
    data: { mustChangePassword: false },
    select: { id: true },
  });

  const already = await prisma.client.count({
    where: { tenantId, externalCode: { startsWith: "demo-" } },
  });
  if (already > 0) {
    return {
      status: "PROVISIONED",
      tenantId,
      tenantCreated: provisioned.tenantCreated,
      sampleDataCreated: false,
    };
  }

  const at = (days: number, hour = 12) => {
    const d = new Date(now.getTime() + days * DAY_MS);
    d.setUTCHours(hour, 0, 0, 0);
    return d;
  };

  await prisma.$transaction(async (tx) => {
    const clientIds = new Map<number, number>();
    for (const c of CLIENTES) {
      const row = await tx.client.create({
        data: {
          tenantId,
          externalCode: `demo-cliente-${c.n}`,
          type: c.type,
          name: c.name,
          email: `cliente${c.n}@example.com`,
          phone: `(51) 3000-000${c.n}`,
          city: c.city,
          state: c.state,
          responsibleLawyerId: viewer.id,
          notes: "Cliente fictício do escritório de demonstração.",
        },
        select: { id: true },
      });
      clientIds.set(c.n, row.id);
    }
    for (const p of PROCESSOS) {
      const proc = await tx.process.create({
        data: {
          tenantId,
          externalCode: `demo-processo-${p.n}`,
          internalNumber: `DEMO-${String(p.n).padStart(3, "0")}`,
          clientId: clientIds.get(p.cliente)!,
          area: p.area,
          status: p.status,
          priority: p.priority,
          court: p.court,
          state: "RS",
          district: "Porto Alegre",
          opposingParty: p.opposing,
          claimValue: p.value,
          description: p.desc,
          responsibleLawyerId: viewer.id,
          createdById: viewer.id,
        },
        select: { id: true },
      });
      if (p.status === "finalizado") continue;
      await tx.deadline.create({
        data: {
          processId: proc.id,
          title: p.n % 2 ? "Prazo para réplica" : "Prazo para manifestação",
          dueDate: at(3 + p.n * 2),
          priority: p.priority,
          responsibleId: viewer.id,
        },
      });
      if (p.status === "em_andamento") {
        await tx.hearing.create({
          data: {
            processId: proc.id,
            date: at(7 + p.n * 3, 17),
            type: p.n % 2 ? "Conciliação" : "Instrução",
            court: p.court,
            location: "Fórum (endereço fictício)",
            status: "agendada",
            responsibleId: viewer.id,
          },
        });
      }
    }
  });

  return {
    status: "PROVISIONED",
    tenantId,
    tenantCreated: provisioned.tenantCreated,
    sampleDataCreated: true,
  };
}
