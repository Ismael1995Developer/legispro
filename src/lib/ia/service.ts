/**
 * IA no Legispro (Feature-027.5): monta o texto de cada tarefa DENTRO do
 * escritório e pede à LeadForge. Regras daqui:
 *
 * - Resumo de publicação: o texto sai da publicação do próprio escritório
 *   (tenantId); publicação de processo em SEGREDO DE JUSTIÇA nunca é enviada.
 * - Correção de texto e cadastro: o texto vem da tela (o que a pessoa digitou
 *   ou colou), com o mesmo limite da LeadForge.
 * - O resultado é PROPOSTA: nada é gravado aqui; a tela mostra e a pessoa
 *   aplica (e salva pelo fluxo normal).
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  isRecordInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import {
  IA_TASKS,
  readIaBridgeConfig,
  runIaTask,
  type IaBridgeResult,
  type IaRunResult,
} from "./leadforge-client";

export const iaRunSchema = z.discriminatedUnion("task", [
  z
    .object({
      task: z.literal("resumo_publicacao"),
      publicationId: z.number().int().positive(),
      modelRef: z.string().max(40).nullish(),
    })
    .strict(),
  z
    .object({
      task: z.literal("corrigir_texto"),
      text: z.string().trim().min(3).max(12_000),
      modelRef: z.string().max(40).nullish(),
    })
    .strict(),
  z
    .object({
      task: z.literal("preencher_cadastro"),
      text: z.string().trim().min(3).max(6_000),
      modelRef: z.string().max(40).nullish(),
    })
    .strict(),
]);
export type IaRunRequest = z.infer<typeof iaRunSchema>;

export { IA_TASKS };

export class IaRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "IaRequestError";
  }
}

/** Escopo da permissão `processes:VIEW` de quem pediu (Feature-031.7). */
export interface IaAccess {
  scope: PermissionScope;
  ctx: ScopeContext;
}

/** Texto que vai para a IA, já conferido contra o escritório. */
export async function resolveIaText(
  request: IaRunRequest,
  tenantId: string,
  access?: IaAccess,
): Promise<string> {
  if (request.task !== "resumo_publicacao") return request.text;
  const publication = await prisma.courtPublication.findFirst({
    where: { id: request.publicationId, tenantId },
    select: {
      text: true,
      category: true,
      processNumber: true,
      process: {
        select: {
          segredoJustica: true,
          responsibleLawyerId: true,
          departmentId: true,
          departmentSource: true,
        },
      },
    },
  });
  if (!publication) throw new IaRequestError("Publicação não encontrada.", 404);

  // Escopo: quem só vê "os seus" processos não resume publicação de processo
  // alheio (nem a que não está ligada a processo nenhum) só por ter
  // `processes:VIEW` de qualquer escopo.
  if (
    access &&
    !isRecordInScope(
      access.scope,
      publication.process ?? { responsibleLawyerId: null },
      access.ctx,
    )
  ) {
    throw new IaRequestError("Sem acesso a esta publicação.", 403);
  }

  // Segredo de justiça: o vínculo (`processId`) pode faltar (CNJ ambíguo ou
  // processo ainda não cadastrado). Sem vínculo, confere pelo NÚMERO se o
  // escritório tem algum processo sigiloso com esse CNJ.
  // Feature-074: comunicação classificada como sigilosa também não vai.
  const sigiloso =
    publication.category === "SIGILOSO" ||
    publication.process?.segredoJustica ||
    (!publication.process &&
      publication.processNumber &&
      (await prisma.process.findFirst({
        where: {
          tenantId,
          processNumber: publication.processNumber,
          segredoJustica: true,
        },
        select: { id: true },
      })));
  if (sigiloso) {
    throw new IaRequestError(
      "Processo em segredo de justiça: a IA não é usada.",
      403,
    );
  }
  if (!publication.text.trim()) {
    throw new IaRequestError("A publicação não tem texto.", 409);
  }
  return publication.text.slice(0, 20_000);
}

export async function runIa(
  request: IaRunRequest,
  tenant: { tenantId: string; tenantSlug: string },
  fetchImpl: typeof fetch = fetch,
  access?: IaAccess,
): Promise<IaBridgeResult<IaRunResult>> {
  const config = readIaBridgeConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      code: "NOT_CONFIGURED",
      error: "A IA não está configurada neste servidor.",
    };
  }
  const text = await resolveIaText(request, tenant.tenantId, access);
  return runIaTask(
    config,
    {
      tenantSlug: tenant.tenantSlug,
      task: request.task,
      text,
      modelRef: request.modelRef ?? null,
      requestId: randomBytes(16).toString("hex"),
    },
    fetchImpl,
  );
}

/** Permissão exigida por tarefa (RBAC do Legispro). */
export function iaPermissionFor(task: IaRunRequest["task"]): {
  resource: string;
  action: "VIEW" | "EDIT" | "CREATE";
} {
  if (task === "resumo_publicacao")
    return { resource: "processes", action: "VIEW" };
  return { resource: "clients", action: "CREATE" };
}
