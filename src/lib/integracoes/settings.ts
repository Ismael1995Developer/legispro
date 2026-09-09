/**
 * Armazenamento chave/valor para configurações de integrações (credenciais e
 * tokens). Uso restrito ao servidor (rotas admin).
 *
 * Fase 1.2E (MT-4) — `tenantId` obrigatório (nunca opcional): cada tenant
 * conecta suas próprias integrações (Google Agenda, DJEN), então a MESMA
 * `key` (ex.: "google_refresh_token") precisa existir uma vez por tenant,
 * nunca compartilhada. `Setting.tenantId` já existe no schema com
 * `@@unique([tenantId, key])` desde a Fase 1.1 — este módulo só nunca tinha
 * sido migrado para usá-lo (gap documentado em MT3_AGENDA_SECURITY.md,
 * fechado agora). Passe `null` apenas para uma configuração genuinamente de
 * PLATAFORMA (nenhuma existe hoje neste módulo — todo chamador atual é
 * tenant-aware).
 */

import { prisma } from "@/lib/prisma";

export async function getSetting(
  key: string,
  tenantId: string | null,
): Promise<string | null> {
  const row = await prisma.setting.findFirst({ where: { key, tenantId } });
  return row?.value ?? null;
}

export async function getSettings(
  keys: string[],
  tenantId: string | null,
): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany({
    where: { key: { in: keys }, tenantId },
  });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function setSetting(
  key: string,
  value: string,
  tenantId: string | null,
): Promise<void> {
  const existing = await prisma.setting.findFirst({ where: { key, tenantId } });
  if (existing) {
    await prisma.setting.update({
      where: { id: existing.id },
      data: { value },
    });
  } else {
    await prisma.setting.create({ data: { key, value, tenantId } });
  }
}

export async function deleteSetting(
  key: string,
  tenantId: string | null,
): Promise<void> {
  await prisma.setting.deleteMany({ where: { key, tenantId } });
}
