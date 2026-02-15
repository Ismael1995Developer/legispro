/**
 * Gerenciador de UUID único por usuário
 * Gera e persiste UUID na primeira visita
 * Associa a email quando fornecido
 * Mantém histórico mesmo após limpar cookies
 */

const UUID_STORAGE_KEY = "behavior-uuid";
const UUID_EMAIL_ASSOCIATION_KEY = "behavior-uuid-email";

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
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    // Fallback para SSR
    return "anonymous-" + Date.now();
  }

  try {
    // Tentar obter UUID existente
    const existing = localStorage.getItem(UUID_STORAGE_KEY);
    if (existing) {
      return existing;
    }

    // Criar novo UUID
    const newUUID = generateUUID();
    localStorage.setItem(UUID_STORAGE_KEY, newUUID);
    return newUUID;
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
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }

  try {
    const userId = getOrCreateUserId();
    const association = {
      userId,
      email: email.toLowerCase().trim(),
      timestamp: Date.now(),
    };

    localStorage.setItem(
      UUID_EMAIL_ASSOCIATION_KEY,
      JSON.stringify(association),
    );
  } catch (error) {
    console.error("Erro ao associar email ao UUID:", error);
  }
}

/**
 * Obtém UUID associado a um email (se existir)
 */
export function getUserIdByEmail(email: string): string | null {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return null;
  }

  try {
    const stored = localStorage.getItem(UUID_EMAIL_ASSOCIATION_KEY);
    if (!stored) return null;

    const association = JSON.parse(stored);
    if (association.email === email.toLowerCase().trim()) {
      return association.userId;
    }

    return null;
  } catch (error) {
    console.error("Erro ao obter UUID por email:", error);
    return null;
  }
}

/**
 * Obtém email associado ao UUID atual (se existir)
 */
export function getEmailByUserId(): string | null {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return null;
  }

  try {
    const stored = localStorage.getItem(UUID_EMAIL_ASSOCIATION_KEY);
    if (!stored) return null;

    const association = JSON.parse(stored);
    const currentUserId = getOrCreateUserId();

    if (association.userId === currentUserId) {
      return association.email;
    }

    return null;
  } catch (error) {
    console.error("Erro ao obter email por UUID:", error);
    return null;
  }
}
