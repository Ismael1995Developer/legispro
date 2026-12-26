"use client";

import type { ReactNode } from "react";
import { useCampaignHref } from "@/lib/landing/use-campaign-href";

/** Link entre páginas públicas que não perde as UTMs da visita. */
export function CampaignLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={useCampaignHref(href)} className={className}>
      {children}
    </a>
  );
}
