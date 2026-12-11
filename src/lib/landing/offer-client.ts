import type { OfferResult } from "./offer";

export type OfferBody = { result?: OfferResult; base?: unknown };

let request: Promise<OfferBody> | null = null;

/** `/api/landing/oferta`, uma vez por carregamento da página. Nunca rejeita. */
export function fetchOfferOnce(): Promise<OfferBody> {
  request ??= fetch("/api/landing/oferta")
    .then((response) => response.json() as Promise<OfferBody>)
    .catch(() => ({}));
  return request;
}
