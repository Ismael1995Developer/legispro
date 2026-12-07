/**
 * Leitura e gravação da identidade do escritório nos documentos:
 * - texto (nome, OAB, contato) em `Tenant.contact`;
 * - identidade visual em `Setting` `documentos.identidade-visual`;
 * - logotipo em `Setting` `documentos.logo` (base64 + dimensões).
 *
 * Sempre no tenant da sessão: nada aqui aceita `tenantId` vindo do corpo.
 * Logotipo e identidade visual entram na cota de armazenamento do escritório
 * (ver `usedStorageBytes`), com reserva sob trava, e toda alteração vai para
 * o log de auditoria — só os NOMES dos campos e o tipo/tamanho da imagem,
 * nunca os dados em si.
 *
 * Só servidor (Prisma, file-type, jsPDF em Node).
 */
import type { Prisma } from "@prisma/client";
import { jsPDF } from "jspdf";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { utf8Bytes, withStorageReservation } from "@/lib/modules/quotas";
import {
  checkAllowedFileType,
  type AllowedFileType,
} from "@/lib/uploads/file-type-guard";
import {
  BRANDING_SETTING_KEY,
  documentBrandingSchema,
  normalizeBranding,
  parseStoredBranding,
  type DocumentBranding,
} from "./branding";
import {
  OFFICE_IDENTITY_KEYS,
  identityFields,
  officeIdentitySchema,
  parseStoredIdentity,
  resolveOfficeIdentity,
  type OfficeIdentity,
  type ResolvedOfficeIdentity,
} from "./identidade";
import {
  LOGO_DIMENSION_MESSAGES,
  LOGO_MAX_BYTES,
  LOGO_SETTING_KEY,
  checkLogoDimensions,
  imageSize,
  parseStoredLogo,
  toLogoAsset,
  type LogoAsset,
  type LogoMimeType,
  type StoredLogo,
} from "./logo-image";

export class DocumentBrandingError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "DocumentBrandingError";
  }
}

const LOGO_ALLOWLIST: readonly AllowedFileType[] = [
  { mime: "image/png", ext: "png" },
  { mime: "image/jpeg", ext: "jpg" },
];

export interface DocumentIdentityView {
  /** O que a pessoa gravou (formulário). */
  profile: OfficeIdentity;
  /** O que vai para o documento: perfil + o que foi deduzido do escritório. */
  resolved: ResolvedOfficeIdentity;
  /** Identidade visual padrão do escritório. */
  branding: DocumentBranding;
  logo: LogoAsset | null;
}

export async function readDocumentIdentity(
  tenantId: string,
): Promise<DocumentIdentityView> {
  const [tenant, primaryOab, primaryUnit, settings] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, contact: true },
    }),
    // Primeira OAB cadastrada (a do titular, na configuração inicial).
    prisma.monitoredOab.findFirst({
      where: { tenantId },
      orderBy: { id: "asc" },
      select: {
        uf: true,
        number: true,
        label: true,
        user: { select: { name: true } },
      },
    }),
    prisma.tenantUnit.findFirst({
      where: { tenantId, isPrimary: true, active: true },
      select: { document: true },
    }),
    prisma.setting.findMany({
      where: {
        tenantId,
        key: { in: [LOGO_SETTING_KEY, BRANDING_SETTING_KEY] },
      },
      select: { key: true, value: true },
    }),
  ]);
  const byKey = new Map(settings.map((s) => [s.key, s.value]));
  const profile = parseStoredIdentity(tenant?.contact);
  const resolved = resolveOfficeIdentity(profile, {
    tenantName: tenant?.name ?? "",
    primaryOab: primaryOab
      ? {
          uf: primaryOab.uf,
          number: primaryOab.number,
          label: primaryOab.user?.name ?? primaryOab.label,
        }
      : null,
    primaryUnitDocument: primaryUnit?.document ?? null,
  });
  const logo = parseStoredLogo(byKey.get(LOGO_SETTING_KEY));
  return {
    profile,
    resolved,
    branding: parseStoredBranding(byKey.get(BRANDING_SETTING_KEY)),
    logo: logo ? toLogoAsset(logo) : null,
  };
}

/** Só os campos de texto resolvidos (para as variáveis do servidor). */
export async function readResolvedOfficeIdentity(
  tenantId: string,
): Promise<OfficeIdentity> {
  return identityFields((await readDocumentIdentity(tenantId)).resolved);
}

export async function saveOfficeIdentity(
  tenantId: string,
  actorId: number,
  input: unknown,
): Promise<DocumentIdentityView> {
  const parsed = officeIdentitySchema.safeParse(input);
  if (!parsed.success) {
    throw new DocumentBrandingError(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
    );
  }

  await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { contact: true },
    });
    // `contact` é JSON livre: preserva chaves que não são deste formulário.
    const current =
      tenant?.contact &&
      typeof tenant.contact === "object" &&
      !Array.isArray(tenant.contact)
        ? (tenant.contact as Record<string, unknown>)
        : {};
    const before = parseStoredIdentity(current);
    const changed = OFFICE_IDENTITY_KEYS.filter(
      (key) => before[key] !== parsed.data[key],
    );
    if (changed.length === 0) return;
    await tx.tenant.update({
      where: { id: tenantId },
      data: {
        contact: { ...current, ...parsed.data } as Prisma.InputJsonValue,
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "OFFICE_IDENTITY_UPDATE",
        entityType: "Tenant",
        entityId: tenantId,
        changes: { fields: changed },
      },
      tx,
    );
  });

  return readDocumentIdentity(tenantId);
}

/** Grava um `Setting` do escritório reservando a diferença na cota. */
async function upsertCountedSetting(
  tenantId: string,
  key: string,
  value: string,
  audit: Omit<Parameters<typeof recordAudit>[0], "tenantId">,
) {
  const existing = await prisma.setting.findFirst({
    where: { tenantId, key },
    select: { value: true },
  });
  const delta = utf8Bytes(value) - (existing ? utf8Bytes(existing.value) : 0);
  await withStorageReservation(tenantId, delta, async (tx) => {
    await tx.setting.upsert({
      where: { tenantId_key: { tenantId, key } },
      create: { tenantId, key, value },
      update: { value },
    });
    await recordAudit({ ...audit, tenantId }, tx);
  });
}

export async function saveDocumentBranding(
  tenantId: string,
  actorId: number,
  input: unknown,
): Promise<DocumentIdentityView> {
  const parsed = documentBrandingSchema.safeParse(input);
  if (!parsed.success) {
    throw new DocumentBrandingError(
      "Identidade visual inválida: confira margens (10 a 45 mm) e a opacidade da marca-d'água.",
    );
  }
  const branding = normalizeBranding(parsed.data);
  await upsertCountedSetting(
    tenantId,
    BRANDING_SETTING_KEY,
    JSON.stringify(branding),
    {
      actorId,
      action: "DOCUMENT_BRANDING_UPDATE",
      entityType: "Tenant",
      entityId: tenantId,
      changes: {
        logoAlign: branding.logoAlign,
        logoSize: branding.logoSize,
        watermark: branding.watermark.enabled,
      },
    },
  );
  return readDocumentIdentity(tenantId);
}

function hasJpegScanAndEnd(bytes: Uint8Array): boolean {
  let end = bytes.length;
  // Alguns editores deixam bytes nulos depois do EOI.
  while (end > 2 && bytes[end - 1] === 0) end--;
  if (bytes[end - 2] !== 0xff || bytes[end - 1] !== 0xd9) return false;
  for (let i = 2; i < end - 3; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xda) return true;
  }
  return false;
}

/**
 * Prova que o jsPDF desenha a imagem (o mesmo motor da prévia e do PDF).
 * PNG com cabeçalho certo e dados corrompidos passa na checagem de tipo,
 * mas não aqui. JPEG o jsPDF embute sem decodificar: confere ao menos a
 * estrutura (início dos dados SOS e fim EOI), senão um arquivo truncado
 * viraria um logotipo que não aparece.
 */
function assertDecodes(bytes: Uint8Array, mime: LogoMimeType) {
  try {
    if (mime === "image/jpeg" && !hasJpegScanAndEnd(bytes)) {
      throw new Error("JPEG incompleto");
    }
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.addImage(
      new Uint8Array(bytes),
      mime === "image/png" ? "PNG" : "JPEG",
      0,
      0,
      10,
      10,
    );
  } catch {
    throw new DocumentBrandingError(
      "Não foi possível ler a imagem. Exporte o logotipo de novo em PNG ou JPG.",
    );
  }
}

/** Valida e normaliza o arquivo enviado. Exportado para teste. */
export async function validateLogoBytes(
  bytes: Uint8Array,
): Promise<StoredLogo> {
  if (bytes.length === 0) throw new DocumentBrandingError("Arquivo vazio.");
  if (bytes.length > LOGO_MAX_BYTES) {
    throw new DocumentBrandingError(
      "Logotipo muito grande (máximo 1 MB).",
      413,
    );
  }
  // Tipo REAL pelos bytes, nunca pelo nome ou Content-Type (OSS-A2). SVG,
  // HTML, executável e afins não têm assinatura de PNG/JPEG e param aqui.
  const type = await checkAllowedFileType(bytes, LOGO_ALLOWLIST);
  if (!type.ok) {
    throw new DocumentBrandingError("Use um arquivo PNG ou JPG.", 415);
  }
  const size = imageSize(bytes);
  if (!size) {
    throw new DocumentBrandingError(
      "Não foi possível ler as dimensões da imagem.",
    );
  }
  const problem = checkLogoDimensions(size);
  if (problem)
    throw new DocumentBrandingError(LOGO_DIMENSION_MESSAGES[problem]);
  const mime = type.detected.mime as LogoMimeType;
  assertDecodes(bytes, mime);
  return {
    mime,
    base64: Buffer.from(bytes).toString("base64"),
    width: size.width,
    height: size.height,
  };
}

export async function saveOfficeLogo(
  tenantId: string,
  actorId: number,
  bytes: Uint8Array,
): Promise<DocumentIdentityView> {
  const logo = await validateLogoBytes(bytes);
  await upsertCountedSetting(tenantId, LOGO_SETTING_KEY, JSON.stringify(logo), {
    actorId,
    action: "OFFICE_LOGO_UPDATE",
    entityType: "Tenant",
    entityId: tenantId,
    changes: {
      mime: logo.mime,
      bytes: bytes.length,
      width: logo.width,
      height: logo.height,
    },
  });
  return readDocumentIdentity(tenantId);
}

export async function removeOfficeLogo(
  tenantId: string,
  actorId: number,
): Promise<DocumentIdentityView> {
  await prisma.$transaction(async (tx) => {
    const removed = await tx.setting.deleteMany({
      where: { tenantId, key: LOGO_SETTING_KEY },
    });
    if (removed.count > 0) {
      await recordAudit(
        {
          actorId,
          tenantId,
          action: "OFFICE_LOGO_REMOVE",
          entityType: "Tenant",
          entityId: tenantId,
        },
        tx,
      );
    }
  });
  return readDocumentIdentity(tenantId);
}
