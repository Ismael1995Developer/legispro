/**
 * Gerenciador de UUID único por usuário
 * Gera e persiste UUID na primeira visita
 * Associa a email quando fornecido
 * Mantém histórico mesmo após limpar cookies
 */

const UUID_STORAGE_KEY = "behavior-uuid";
const UUID_EMAIL_ASSOCIATIONS_KEY = "behavior-uuid-email-associations";
const LEGACY_UUID_EMAIL_ASSOCIATION_KEY = "behavior-uuid-email";
const UUID_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 dias
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface StoredUuid {
  userId: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

interface StoredEmailAssociation {
  userId: string;
  email: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

type EmailAssociationMap = Record<string, StoredEmailAssociation>;

function hasStorageSupport(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function isValidTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function normalizeEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  return normalized ? normalized : null;
}

function parseStoredUuid(raw: string, now: number): StoredUuid | null {
  const trimmedRaw = raw.trim();

  // Migração do formato legado: apenas o UUID em texto puro.
  if (isValidUuid(trimmedRaw)) {
    return {
      userId: trimmedRaw,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + UUID_TTL_MS,
    };
  }

  try {
    const parsed = JSON.parse(trimmedRaw) as
      | (Partial<StoredUuid> & { value?: unknown })
      | null;

    if (!parsed || typeof parsed !== "object") return null;

    const candidateUserId =
      typeof parsed.userId === "string"
        ? parsed.userId
        : typeof parsed.value === "string"
          ? parsed.value
          : "";

    if (!isValidUuid(candidateUserId)) return null;

    const createdAt = isValidTimestamp(parsed.createdAt)
      ? parsed.createdAt
      : now;
    const updatedAt = isValidTimestamp(parsed.updatedAt)
      ? parsed.updatedAt
      : createdAt;
    const expiresAt = isValidTimestamp(parsed.expiresAt)
      ? parsed.expiresAt
      : updatedAt + UUID_TTL_MS;

    if (expiresAt <= now) return null;

    return {
      userId: candidateUserId,
      createdAt,
      updatedAt,
      expiresAt,
    };
  } catch {
    return null; // PORQUE retornou null aqui podemos reportar uma falha no sistema
  }
}

function parseAssociationCandidate(
  value: unknown,
  now: number,
  fallbackUserId?: string,
): StoredEmailAssociation | null {
  if (!value || typeof value !== "object") return null;

  const parsed = value as Partial<StoredEmailAssociation> & {
    timestamp?: unknown;
  };

  const userId =
    typeof parsed.userId === "string" && parsed.userId.trim()
      ? parsed.userId
      : fallbackUserId;
  const email =
    typeof parsed.email === "string" ? normalizeEmail(parsed.email) : null;

  if (!userId || !email) return null;

  const fallbackTimestamp = isValidTimestamp(parsed.timestamp)
    ? parsed.timestamp
    : now;
  const createdAt = isValidTimestamp(parsed.createdAt)
    ? parsed.createdAt
    : fallbackTimestamp;
  const updatedAt = isValidTimestamp(parsed.updatedAt)
    ? parsed.updatedAt
    : fallbackTimestamp;
  const expiresAt = isValidTimestamp(parsed.expiresAt)
    ? parsed.expiresAt
    : updatedAt + UUID_TTL_MS;

  if (expiresAt <= now) return null;

  return {
    userId,
    email,
    createdAt,
    updatedAt,
    expiresAt,
  };
}

function loadEmailAssociations(now: number): EmailAssociationMap {
  const mergedAssociations: EmailAssociationMap = {};

  const currentRaw = localStorage.getItem(UUID_EMAIL_ASSOCIATIONS_KEY);
  if (currentRaw) {
    try {
      const parsed = JSON.parse(currentRaw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        Object.entries(parsed).forEach(([userId, value]) => {
          const association = parseAssociationCandidate(value, now, userId);
          if (association) {
            mergedAssociations[userId] = association;
          }
        });
      }
    } catch {
      // Ignorar dado corrompido e sobrescrever com estrutura limpa.
    }
  }

  // Migração do formato legado (chave única).
  const legacyRaw = localStorage.getItem(LEGACY_UUID_EMAIL_ASSOCIATION_KEY);
  if (legacyRaw) {
    try {
      const legacyParsed = JSON.parse(legacyRaw) as unknown;
      const legacyAssociation = parseAssociationCandidate(legacyParsed, now);
      if (legacyAssociation) {
        const existing = mergedAssociations[legacyAssociation.userId];
        if (!existing || existing.updatedAt <= legacyAssociation.updatedAt) {
          mergedAssociations[legacyAssociation.userId] = legacyAssociation;
        }
      }
    } catch {
      // Ignorar legado corrompido.
    }
    localStorage.removeItem(LEGACY_UUID_EMAIL_ASSOCIATION_KEY);
  }

  const sanitized: EmailAssociationMap = {};
  Object.entries(mergedAssociations).forEach(([userId, association]) => {
    if (
      association.userId &&
      association.email &&
      association.expiresAt > now &&
      userId === association.userId
    ) {
      sanitized[userId] = association;
    }
  });

  localStorage.setItem(UUID_EMAIL_ASSOCIATIONS_KEY, JSON.stringify(sanitized));
  return sanitized;
}

/**
 * Gera um UUID v4 simples
 */
function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Obtém ou cria UUID do usuário
 */
export function getOrCreateUserId(): string {
  if (!hasStorageSupport()) {
    // Fallback para SSR
    return "anonymous-" + Date.now();
  }

  try {
    const now = Date.now();
    const rawStoredUuid = localStorage.getItem(UUID_STORAGE_KEY);

    if (rawStoredUuid) {
      const parsedStoredUuid = parseStoredUuid(rawStoredUuid, now);
      if (parsedStoredUuid) {
        const refreshedUuid: StoredUuid = {
          ...parsedStoredUuid,
          updatedAt: now,
          expiresAt: now + UUID_TTL_MS,
        };
        localStorage.setItem(UUID_STORAGE_KEY, JSON.stringify(refreshedUuid));
        return refreshedUuid.userId;
      }

      // UUID inválido/corrompido/expirado.
      localStorage.removeItem(UUID_STORAGE_KEY);
    }

    const newUuid = generateUUID();
    const storedUuid: StoredUuid = {
      userId: newUuid,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + UUID_TTL_MS,
    };

    localStorage.setItem(UUID_STORAGE_KEY, JSON.stringify(storedUuid));
    return newUuid;
  } catch (error) {
    console.error("Erro ao gerenciar UUID:", error);
    // Fallback
    return "anonymous-" + Date.now();
  }
}

/**
 * Associa email ao UUID
 * Permite rastrear histórico mesmo se cookies forem limpos
 */
export function associateEmailToUserId(email: string): void {
  if (!hasStorageSupport()) {
    return;
  }

  try {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return;

    const userId = getOrCreateUserId();
    const now = Date.now();
    const associations = loadEmailAssociations(now);
    const existingAssociation = associations[userId];

    associations[userId] = {
      userId,
      email: normalizedEmail,
      createdAt: existingAssociation?.createdAt || now,
      updatedAt: now,
      expiresAt: now + UUID_TTL_MS,
    };

    localStorage.setItem(
      UUID_EMAIL_ASSOCIATIONS_KEY,
      JSON.stringify(associations),
    );
  } catch (error) {
    console.error("Erro ao associar email ao UUID:", error);
  }
}

/**
 * Obtém UUID associado a um email (se existir)
 */
export function getUserIdByEmail(email: string): string | null {
  if (!hasStorageSupport()) {
    return null;
  }

  try {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return null;

    const associations = loadEmailAssociations(Date.now());
    const matchingAssociations = Object.values(associations)
      .filter((association) => association.email === normalizedEmail)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    return matchingAssociations[0]?.userId || null;
  } catch (error) {
    console.error("Erro ao obter UUID por email:", error);
    return null;
  }
}

/**
 * Obtém email associado ao UUID atual (se existir)
 */
export function getEmailByUserId(): string | null {
  if (!hasStorageSupport()) {
    return null;
  }

  try {
    const currentUserId = getOrCreateUserId();
    const associations = loadEmailAssociations(Date.now());
    return associations[currentUserId]?.email || null;
  } catch (error) {
    console.error("Erro ao obter email por UUID:", error);
    return null;
  }
}
