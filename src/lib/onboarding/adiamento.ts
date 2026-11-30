/**
 * Etapa 2 (C) — "continuar depois" da configuração inicial e do aviso de
 * monitoramento, sem reapresentar pop-ups.
 *
 * Tudo fica no navegador (localStorage): é só preferência de exibição, não
 * muda limite, entitlement nem cobrança. O servidor continua sendo a fonte do
 * que está pendente (`/api/painel/config/escritorio` e
 * `/api/painel/monitoramento/onboarding`).
 */

/** Configuração inicial adiada: o pop-up não abre sozinho de novo. */
export const ONBOARDING_ADIADO_KEY = "legispro:onboarding-escritorio:adiado";
/** Aviso discreto de monitoramento dispensado por alguns dias. */
export const MONITORAMENTO_AVISO_KEY = "legispro:aviso-monitoramento:adiado";
/** Evento para reabrir a configuração inicial a partir de um aviso. */
export const REABRIR_ONBOARDING_EVENT = "legispro-office-setup-open";
/** Disparado ao adiar, para o painel inicial mostrar "Continuar configuração". */
export const ONBOARDING_ADIADO_EVENT = "legispro-office-setup-postponed";

export const AVISO_MONITORAMENTO_DIAS = 7;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function marcarAdiado(
  key: string,
  now: Date = new Date(),
  storage: Storage | null = safeStorage(),
): void {
  try {
    storage?.setItem(key, now.toISOString());
  } catch {
    // Sem armazenamento (modo privado): só não lembra.
  }
}

export function limparAdiado(
  key: string,
  storage: Storage | null = safeStorage(),
): void {
  try {
    storage?.removeItem(key);
  } catch {
    // idem
  }
}

/**
 * Adiado e ainda dentro do prazo? `dias` ausente = adiado até ser limpo
 * (usado pela configuração inicial, que segue disponível pelo aviso).
 */
export function estaAdiado(
  key: string,
  options: { now?: Date; dias?: number; storage?: Storage | null } = {},
): boolean {
  const storage =
    options.storage === undefined ? safeStorage() : options.storage;
  let raw: string | null = null;
  try {
    raw = storage?.getItem(key) ?? null;
  } catch {
    return false;
  }
  if (!raw) return false;
  const when = Date.parse(raw);
  if (Number.isNaN(when)) return false;
  if (options.dias === undefined) return true;
  const now = (options.now ?? new Date()).getTime();
  return now - when < options.dias * 24 * 60 * 60 * 1000;
}

export interface MonitoramentoComercial {
  entitled: boolean;
  oabsInUse: number;
}

/**
 * Monitoramento contratado e nenhuma OAB pedida/ativa nele: orientar a
 * configurar. Sem contrato, nada é sugerido aqui (a oferta fica na tela de
 * planos, sem insistência).
 */
export function precisaConfigurarMonitoramento(
  commercial: MonitoramentoComercial | null | undefined,
): boolean {
  return Boolean(commercial?.entitled) && (commercial?.oabsInUse ?? 0) === 0;
}
