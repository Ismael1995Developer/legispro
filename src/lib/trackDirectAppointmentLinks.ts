"use client";

import {
  trackAppointmentClick,
  type AppointmentButtonContext,
} from "./analytics";

/**
 * Determina a posição do elemento na página
 */
function getElementPosition(element: HTMLElement): string {
  const rect = element.getBoundingClientRect();
  const scrollTop = window.scrollY;
  const elementTop = rect.top + scrollTop;
  const pageHeight = document.documentElement.scrollHeight;
  const relativePosition = elementTop / pageHeight;

  if (relativePosition < 0.33) return "top";
  if (relativePosition < 0.66) return "middle";
  return "bottom";
}

/**
 * Determina o contexto do botão baseado na estrutura DOM
 */
function getButtonContext(element: HTMLElement): AppointmentButtonContext {
  // Verificar classes e estrutura para determinar contexto
  if (element.closest("header")) {
    return "header";
  }
  if (element.closest("footer")) {
    return "footer";
  }
  if (
    element.closest('[class*="hero"]') ||
    element.closest('[class*="Hero"]')
  ) {
    return "hero";
  }
  if (
    element.closest('[class*="cta"]') ||
    element.closest('[class*="CTA"]') ||
    element.closest('[class*="CTASection"]')
  ) {
    return "cta-section";
  }
  if (
    element.closest('[class*="about"]') ||
    element.closest('[class*="About"]') ||
    element.closest('[class*="AboutSection"]')
  ) {
    return "about-section";
  }
  if (
    element.closest('[class*="etapas"]') ||
    element.closest('[class*="Etapas"]') ||
    element.closest('[class*="EtapasAtendimento"]')
  ) {
    return "etapas-atendimento";
  }
  if (
    element.closest('[class*="atendimento-digital"]') ||
    element.closest('[class*="AtendimentoDigital"]')
  ) {
    return "atendimento-digital";
  }
  if (
    element.closest('[class*="mobile-menu"]') ||
    element.closest('[class*="MobileMenu"]')
  ) {
    return "mobile-menu";
  }

  // Verificar se está em uma página de serviço
  const pathname = window.location.pathname;
  if (pathname.includes("/servicos/")) {
    // Verificar posição na página
    const position = getElementPosition(element);
    if (position === "top") return "service-page-header";
    if (position === "bottom") return "service-page-footer";
    return "service-page-cta";
  }

  return "other";
}

/**
 * Rastreia cliques em links diretos de agendamento
 * Deve ser chamado após o componente montar
 */
export function trackDirectAppointmentLinks() {
  if (typeof window === "undefined") return;

  // Encontrar todos os links que apontam para o Google Calendar ou agendamento
  const appointmentLinks = document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="calendar.app.google"], a[href*="agendamento"]',
  );

  appointmentLinks.forEach((link) => {
    // Evitar múltiplos listeners
    if (link.dataset.tracked === "true") return;
    link.dataset.tracked = "true";

    link.addEventListener(
      "click",
      (e) => {
        const linkElement = e.currentTarget as HTMLAnchorElement;

        // Determinar contexto baseado na posição e classe do elemento
        const context = getButtonContext(linkElement);
        const position = getElementPosition(linkElement);

        // Rastrear clique
        trackAppointmentClick({
          context,
          position,
        });
      },
      { once: false }, // Permitir múltiplos cliques
    );
  });
}
