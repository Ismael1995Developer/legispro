"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { services } from "@/data/services";

export default function PageViewTracker() {
  const pathname = usePathname();
  const { trackPageVisit } = useUserBehavior();

  useEffect(() => {
    if (!pathname || !trackPageVisit) return;

    // Extrair serviceId da URL
    const serviceId = services.find((service) =>
      pathname.startsWith(service.href),
    )?.id;

    // Rastrear visita
    trackPageVisit(pathname, serviceId);
  }, [pathname, trackPageVisit]);

  return null;
}
