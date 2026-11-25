/** Carimba a data quando a autorização liga ou desliga. O cliente não
 * envia o instante — o servidor registra a mudança. */
export function privacyTimestamps(
  current: { lgpdConsent: boolean; marketingConsent: boolean },
  patch: { lgpdConsent?: boolean; marketingConsent?: boolean },
  now = new Date(),
): { lgpdConsentAt?: Date | null; marketingConsentAt?: Date | null } {
  const stamps: {
    lgpdConsentAt?: Date | null;
    marketingConsentAt?: Date | null;
  } = {};
  if (
    patch.lgpdConsent !== undefined &&
    patch.lgpdConsent !== current.lgpdConsent
  ) {
    stamps.lgpdConsentAt = patch.lgpdConsent ? now : null;
  }
  if (
    patch.marketingConsent !== undefined &&
    patch.marketingConsent !== current.marketingConsent
  ) {
    stamps.marketingConsentAt = patch.marketingConsent ? now : null;
  }
  return stamps;
}
