import { checkMetaHealth } from "@/lib/integracoes/meta";
import { runMetaAdsSync } from "./meta-sync";
import type {
  AdvertisingProvider,
  ProviderHealthResult,
  ProviderSyncResult,
} from "./advertising-provider";

export const metaAdsProvider: AdvertisingProvider = {
  platform: "META",

  async healthCheck(): Promise<ProviderHealthResult> {
    return checkMetaHealth();
  },

  async syncAll(
    triggeredById: number | null = null,
  ): Promise<ProviderSyncResult> {
    const result = await runMetaAdsSync(triggeredById);
    return {
      status: result.status,
      recordsRead: result.recordsRead,
      recordsCreated: result.recordsCreated,
      recordsUpdated: result.recordsUpdated,
      errorMessage: result.errorMessage,
    };
  },
};
