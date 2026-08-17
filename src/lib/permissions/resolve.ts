/**
 * Resolve `resource:action` -> `Permission.id`, CRIANDO as linhas que ainda
 * não existirem no banco.
 *
 * Por que isto existe (bug real, achado em produção): `Permission` é um
 * catálogo puro, derivado de `catalog.ts`, e era populado SÓ pelo
 * `prisma/seed-rbac.ts`. Quem salva permissões (`roles/repository.ts` e
 * `users/repository.ts`) fazia `findMany` + descartava em silêncio todo grant
 * sem linha correspondente (`.filter(r !== null)` / `if (!permissionId)
 * continue`). Resultado num banco onde o seed não rodou — ou rodou antes de o
 * catálogo ganhar entradas novas: o admin marca a permissão, a UI manda
 * certo, a API responde 200, e a permissão simplesmente não é gravada. Sem
 * erro em lugar nenhum. É o clássico "marquei tudo, salvei, voltou faltando".
 *
 * A correção é tratar o banco como cache do catálogo (que é a fonte da
 * verdade, em código) em vez de exigir que o seed tenha rodado: se o par é
 * válido no catálogo e falta no banco, cria. `createMany` +
 * `skipDuplicates` cobre a corrida de duas requisições criando o mesmo par
 * (existe `@@unique([resource, action])` no schema).
 *
 * Pares que NÃO estão no catálogo continuam sendo descartados — aí o
 * descarte é correto: é payload inválido, não estado incompleto do banco.
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { actionsForResource, isKnownResource } from "./catalog";

type Client = PrismaClient | Prisma.TransactionClient;

export interface PermissionPairInput {
  resource: string;
  action: string;
}

function dbKey(resource: string, action: string): string {
  return `${resource}:${action}`;
}

/** true se o par existe no catálogo — barra qualquer coisa fora do
 * vocabulário antes de deixar criar linha nova. */
export function isValidPermissionPair(
  resource: string,
  action: string,
): boolean {
  return (
    isKnownResource(resource) &&
    (actionsForResource(resource) as string[]).includes(action)
  );
}

/**
 * Mapa `resource:action` -> id para os pares pedidos, criando no banco os que
 * faltarem (desde que válidos no catálogo). Pares inválidos ficam de fora do
 * mapa — quem chama trata como "ignorar".
 */
export async function resolvePermissionIds(
  pairs: PermissionPairInput[],
  client: Client = prisma,
): Promise<Map<string, number>> {
  const valid = pairs.filter((p) =>
    isValidPermissionPair(p.resource, p.action),
  );
  if (valid.length === 0) return new Map();

  const existing = await client.permission.findMany({
    where: {
      OR: valid.map((p) => ({ resource: p.resource, action: p.action })),
    },
    select: { id: true, resource: true, action: true },
  });
  const byKey = new Map(
    existing.map((p) => [dbKey(p.resource, p.action), p.id]),
  );

  const missing = valid.filter((p) => !byKey.has(dbKey(p.resource, p.action)));
  if (missing.length === 0) return byKey;

  // Dedup: o payload da matriz pode repetir o mesmo par.
  const uniqueMissing = Array.from(
    new Map(missing.map((p) => [dbKey(p.resource, p.action), p])).values(),
  );
  await client.permission.createMany({
    data: uniqueMissing.map((p) => ({
      resource: p.resource,
      action: p.action,
    })),
    skipDuplicates: true,
  });

  const created = await client.permission.findMany({
    where: {
      OR: uniqueMissing.map((p) => ({
        resource: p.resource,
        action: p.action,
      })),
    },
    select: { id: true, resource: true, action: true },
  });
  for (const p of created) byKey.set(dbKey(p.resource, p.action), p.id);

  return byKey;
}
