import { fetchLandingOffer, type OfferResult } from "./offer";

// `cache: "no-store"` da busca tornaria a página dinâmica e sem cache.
const pageFetch: typeof fetch = (input, init) => {
  const { cache: _cache, ...rest } = init ?? {};
  return fetch(input, { ...rest, next: { revalidate: 300 } });
};

/** A oferta lida no servidor pelas páginas públicas, refeita a cada 5 min. */
export function fetchPageOffer(): Promise<OfferResult> {
  return fetchLandingOffer(pageFetch);
}
