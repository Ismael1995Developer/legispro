/**
 * Configuração server-only da integração com a Meta Marketing API. Lê
 * SOMENTE variáveis de ambiente (nunca `Setting`/banco — token não pode
 * dividir o mesmo KV que configs menos sensíveis). Nunca importar este
 * módulo de um componente "use client".
 *
 * `accessToken`/`adAccountId` são os únicos campos realmente obrigatórios
 * para leitura (Insights/Campaigns com um token de usuário do sistema já
 * autorizado); `appId`/`appSecret` são opcionais e só melhoram o health
 * check (permitem `debug_token` para diagnosticar expiração/escopo).
 */

// Conferido em developers.facebook.com/docs/graph-api/guides/versioning em
// 2026-08-11 (versão vigente na época desta implementação). Ajustável via
// META_GRAPH_VERSION sem alterar código — não hardcodar a versão em nenhum
// outro arquivo além deste.
const DEFAULT_GRAPH_VERSION = "v26.0";

export interface MetaConfig {
  appId: string | null;
  appSecret: string | null;
  accessToken: string;
  /** Sem o prefixo "act_" (normalizado aqui; quem monta a URL adiciona). */
  adAccountId: string;
  businessId: string | null;
  graphVersion: string;
}

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

/**
 * Monta a config a partir do ambiente. Retorna `null` se faltar o
 * indispensável (token ou conta) — NUNCA lança. Quem chama decide o que
 * fazer (o health check reporta CONFIGURATION_ERROR em vez de derrubar a
 * rota ou a build).
 */
export function getMetaConfig(): MetaConfig | null {
  const accessToken = clean(process.env.META_ACCESS_TOKEN);
  const adAccountId = clean(process.env.META_AD_ACCOUNT_ID).replace(
    /^act_/,
    "",
  );
  if (!accessToken || !adAccountId) return null;

  return {
    appId: clean(process.env.META_APP_ID) || null,
    appSecret: clean(process.env.META_APP_SECRET) || null,
    accessToken,
    adAccountId,
    businessId: clean(process.env.META_BUSINESS_ID) || null,
    graphVersion:
      clean(process.env.META_GRAPH_VERSION) || DEFAULT_GRAPH_VERSION,
  };
}

export function isMetaConfigured(): boolean {
  return getMetaConfig() !== null;
}

/**
 * Config da Conversions API (CAPI) — deliberadamente SEPARADA de
 * `MetaConfig` acima: token de escopo diferente (do Pixel, gerado no Events
 * Manager, não o token de leitura de anúncios), pode estar presente sem a
 * Marketing API estar configurada e vice-versa.
 */
export interface MetaCapiConfig {
  accessToken: string;
  pixelId: string;
  graphVersion: string;
  /** Só em ambiente de teste — usa o Test Events do Events Manager em vez
   * de contar como evento real (nunca deve ir para produção). */
  testEventCode: string | null;
}

export function getMetaCapiConfig(): MetaCapiConfig | null {
  const accessToken = clean(process.env.META_CAPI_ACCESS_TOKEN);
  const pixelId = clean(process.env.NEXT_PUBLIC_FB_PIXEL_ID);
  if (!accessToken || !pixelId) return null;

  return {
    accessToken,
    pixelId,
    graphVersion:
      clean(process.env.META_GRAPH_VERSION) || DEFAULT_GRAPH_VERSION,
    testEventCode: clean(process.env.META_CAPI_TEST_EVENT_CODE) || null,
  };
}

export function isMetaCapiConfigured(): boolean {
  return getMetaCapiConfig() !== null;
}
