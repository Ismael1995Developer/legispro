"use client";

import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { WHATSAPP, whatsappDemoUrl } from "./content";

/** Pedido de demonstração no WhatsApp comercial, com a mensagem pronta. */
export function WhatsAppDemoLink({
  placement,
  className,
  label = WHATSAPP.demoLabel,
}: {
  placement: string;
  className: string;
  label?: string;
}) {
  return (
    <a
      href={whatsappDemoUrl()}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() =>
        trackLandingInteraction("whatsapp_demo_click", { placement })
      }
    >
      <span>
        {label}
        <span className="sr-only"> (abre em nova aba)</span>
      </span>
    </a>
  );
}
