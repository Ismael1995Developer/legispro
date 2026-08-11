/**
 * Abstração de fonte de investimento em anúncios (Épico 44/45). A
 * Rentabilidade só lê dados já normalizados no Postgres — nunca importa um
 * provider nem sabe o que é Graph API; só as rotas de health/sync usam isto.
 *
 * `syncAll` cobre conta → campanhas → ad sets → ads → insights numa chamada
 * só: nem na Meta nem no Google Ads existe um "syncInsights()" que faça
 * sentido isolado, porque insights dependem de campanhas dependendo da
 * conta — dividir em métodos separados aqui seria uma costura falsa.
 */

export type AdvertisingSyncStatus =
  | "SUCCESS"
  | "PARTIAL"
  | "FAILED"
  | "RATE_LIMITED"
  | "AUTH_ERROR";

export interface ProviderSyncResult {
  status: AdvertisingSyncStatus;
  recordsRead: number;
  recordsCreated: number;
  recordsUpdated: number;
  errorMessage: string | null;
}

export interface ProviderHealthResult {
  status: string;
  message?: string;
  account?: { id: string; name: string; currency: string; timezone: string };
}

export interface AdvertisingProvider {
  readonly platform: string;
  healthCheck(): Promise<ProviderHealthResult>;
  syncAll(triggeredById?: number | null): Promise<ProviderSyncResult>;
}
