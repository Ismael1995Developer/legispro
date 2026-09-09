/**
 * Feature flag do 2FA/TOTP (OSS-A7) — default DESATIVADO. Nada nesta fase
 * lê esta flag além deste helper (nenhuma rota, nenhuma UI wireada); existe
 * para a fase que ligar isto a rotas reais ter um único ponto de decisão.
 *
 * Nenhum usuário existente é ativado automaticamente por nada neste código
 * — ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 8.
 */
export function isTotpFeatureEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.TOTP_2FA_ENABLED === "true";
}
