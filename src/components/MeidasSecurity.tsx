"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const SCROLL_THRESHOLD = 120;

export default function MeidasSecurity() {
  const [isVisible, setIsVisible] = useState(true);
  const [spacerHeight, setSpacerHeight] = useState(0);
  const bannerRef = useRef<HTMLDivElement | null>(null);

  // Lógica de scroll - só roda no cliente (useEffect não executa no SSR)
  useEffect(() => {
    const handleScroll = () => {
      const shouldShow = window.scrollY < SCROLL_THRESHOLD;
      setIsVisible((prev) => (prev === shouldShow ? prev : shouldShow));
    };

<<<<<<< HEAD
=======
    handleScroll();
>>>>>>> c702e69 (feat: banner de alerta de golpes e página alerta-de-golpes)
    const options: AddEventListenerOptions = { passive: true };

    window.addEventListener("scroll", handleScroll, options);
    return () => window.removeEventListener("scroll", handleScroll, options);
  }, []);

  // Ajuste automático da altura do espaçador
  useEffect(() => {
    const updateSpacerHeight = () => {
      if (bannerRef.current) {
        setSpacerHeight(bannerRef.current.offsetHeight);
      }
    };

    updateSpacerHeight();
    window.addEventListener("resize", updateSpacerHeight);
    return () => window.removeEventListener("resize", updateSpacerHeight);
  }, []);

  return (
    <>
      <div
        ref={bannerRef}
        className={`fixed left-0 right-0 top-0 z-[80] transform transition-transform duration-300 ease-out ${
          isVisible ? "translate-y-0" : "-translate-y-full"
        }`}
        role="region"
        aria-label="Aviso de segurança do escritório"
      >
        <div className="bg-amber-300 text-[#201306] border-b border-[#7A0A0A] shadow-lg w-full">
          <div className="flex flex-col gap-1.5 px-3 py-1 text-[11px] leading-snug sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-1.5 sm:text-sm">
            <div className="flex-1 text-left text-[#1B1306]">
              <div className="flex flex-wrap items-center gap-3 font-semibold uppercase tracking-wide text-[#1B1306]">
                <span
                  aria-hidden="true"
                  className="text-xl sm:text-2xl leading-none"
                >
                  ⚠️
                </span>
                <span>Aviso Importante</span>
                <Link
                  href="/alerta-de-golpes"
                  className="rounded-full border border-[#7A0A0A] bg-[#7A0A0A]/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#7A0A0A] transition hover:bg-[#7A0A0A] hover:text-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A0A0A] focus-visible:ring-offset-2 focus-visible:ring-offset-amber-200"
                >
                  Saiba mais
                </Link>
              </div>
              <div className="mt-0.5 font-medium">
                <p>
                  Golpistas usando a imagem da Dra. Karine para solicitar PIX. O
                  escritório não faz cobranças por WhatsApp ou mensagens sem
                  contato formal.
                </p>
              </div>
            </div>

            <div className="flex flex-col border-t border-amber-400 pt-1 text-left font-semibold text-[#1B1306] sm:w-auto sm:flex-row sm:items-center sm:gap-4 sm:border-t-0 sm:border-l sm:pl-5 sm:text-right">
              <span className="text-[10px] uppercase tracking-wide text-[#42180A] sm:text-xs">
                Contatos oficiais
              </span>
              <div className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:gap-4 sm:text-base">
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <span aria-hidden="true">📞</span>
                  (54) 99214-3922
                </span>
                <span className="flex items-center justify-start gap-1 sm:justify-end">
                  <span aria-hidden="true">📧</span>
                  advkarinecorreia@gmail.com
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        style={{ height: isVisible ? spacerHeight : 0 }}
        className="transition-[height] duration-300 ease-out"
      />
    </>
  );
}
