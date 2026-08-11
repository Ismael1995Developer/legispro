/**
 * Stub — Google Ads NÃO está implementado nesta rodada (Épico 44, P2:
 * estabilizar a Meta primeiro; sem credenciais Google disponíveis hoje).
 * Existe só para provar que `AdvertisingProvider` é genérica o bastante
 * para um segundo provider sem mudar Rentabilidade — `platform` é String
 * em todo o schema (não enum fechado), então "GOOGLE" já é um valor válido
 * assim que este provider ganhar uma implementação real.
 */

import type {
  AdvertisingProvider,
  ProviderHealthResult,
  ProviderSyncResult,
} from "./advertising-provider";

const NOT_IMPLEMENTED = "Integração Google Ads ainda não implementada.";

export const googleAdsProvider: AdvertisingProvider = {
  platform: "GOOGLE",

  async healthCheck(): Promise<ProviderHealthResult> {
    return { status: "CONFIGURATION_ERROR", message: NOT_IMPLEMENTED };
  },

  async syncAll(): Promise<ProviderSyncResult> {
    return {
      status: "FAILED",
      recordsRead: 0,
      recordsCreated: 0,
      recordsUpdated: 0,
      errorMessage: NOT_IMPLEMENTED,
    };
  },
};
