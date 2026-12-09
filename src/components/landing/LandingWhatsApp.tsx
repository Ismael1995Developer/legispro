"use client";

import { useEffect, useState } from "react";
import {
  META_CONSENT_EVENT,
  readDocumentConsent,
} from "@/lib/landing/meta-consent";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { WHATSAPP, whatsappUrl } from "./content";

/**
 * Botão fixo no canto inferior direito. Entra depois da decisão de cookies,
 * porque o aviso ocupa a base da tela. No celular fica acima da barra de planos.
 * A mensagem é fixa: nada do visitante vai para o link.
 */
export function LandingWhatsApp() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(readDocumentConsent() !== null);
    update();
    window.addEventListener(META_CONSENT_EVENT, update);
    return () => window.removeEventListener(META_CONSENT_EVENT, update);
  }, []);

  if (!visible) return null;

  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${WHATSAPP.label} (abre em nova aba)`}
      onClick={() => trackLandingInteraction("whatsapp_click")}
      className="land-pop group fixed bottom-20 right-4 z-30 inline-flex h-14 items-center gap-2 rounded-full bg-[#25D366] px-4 text-base font-semibold text-[#0b3d1f] shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-navy sm:bottom-6 sm:right-6"
    >
      <svg
        viewBox="0 0 32 32"
        className="h-7 w-7 shrink-0"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M16.04 3C8.86 3 3.04 8.8 3.04 15.96c0 2.29.6 4.52 1.74 6.49L3 29l6.73-1.76a12.97 12.97 0 0 0 6.3 1.6h.01C23.2 28.84 29 23.03 29 15.88 29 8.73 23.2 3 16.04 3Zm0 23.65h-.01a10.8 10.8 0 0 1-5.5-1.5l-.4-.23-4 1.04 1.07-3.89-.26-.4a10.7 10.7 0 0 1-1.65-5.71c0-5.94 4.84-10.77 10.78-10.77 2.88 0 5.58 1.12 7.62 3.15a10.68 10.68 0 0 1 3.15 7.61c0 5.94-4.84 10.7-10.8 10.7Zm5.91-8.03c-.32-.16-1.92-.95-2.22-1.05-.3-.11-.51-.16-.73.16-.21.32-.84 1.05-1.03 1.27-.19.21-.38.24-.7.08-.32-.16-1.36-.5-2.59-1.6-.96-.85-1.6-1.9-1.79-2.22-.19-.32-.02-.5.14-.65.15-.15.32-.38.48-.56.16-.19.21-.32.32-.54.11-.21.05-.4-.03-.56-.08-.16-.73-1.75-1-2.4-.26-.63-.53-.54-.73-.55h-.62c-.21 0-.56.08-.86.4-.3.32-1.13 1.1-1.13 2.69 0 1.58 1.16 3.12 1.32 3.33.16.21 2.28 3.48 5.53 4.88.77.33 1.37.53 1.84.68.77.25 1.48.21 2.03.13.62-.09 1.92-.78 2.19-1.54.27-.76.27-1.41.19-1.54-.08-.14-.29-.22-.61-.38Z" />
      </svg>
      <span className="hidden sm:inline">{WHATSAPP.label}</span>
    </a>
  );
}
