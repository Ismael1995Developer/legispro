/**
 * Quando pedir localização e notificação de novo.
 * Concedida: não insiste. Primeiro acesso: pede. Recusada ou adiada: espera.
 */

export const PERMISSION_ASK_AGAIN_MS = 12 * 60 * 60 * 1000;
export const WEATHER_REFRESH_MS = 30 * 60 * 1000;

export const GEO_ASKED_KEY = "legispro.geo.askedAt";
export const NOTIFY_ASKED_KEY = "legispro.notify.askedAt";

export type BrowserPermissionState =
  | "granted"
  | "denied"
  | "prompt"
  | "unsupported";

export function shouldRequestPermission(input: {
  state: BrowserPermissionState;
  lastAskedAt: number | null;
  now: number;
  againAfterMs?: number;
}): boolean {
  if (input.state === "granted" || input.state === "unsupported") return false;
  if (input.lastAskedAt === null) return true;
  const wait = input.againAfterMs ?? PERMISSION_ASK_AGAIN_MS;
  return input.now - input.lastAskedAt >= wait;
}

export function readAskedAt(storage: Storage, key: string): number | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
