"use client";

import { useEffect, useState } from "react";
import { withCampaignParams } from "./meta-attribution";

/**
 * O link com as UTMs da visita. O HTML em cache sai sem elas (é igual para
 * todos); o navegador completa depois da hidratação.
 */
export function useCampaignHref<T extends string | null>(href: T): T {
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(window.location.search), []);
  return (href && search ? withCampaignParams(href, search) : href) as T;
}
