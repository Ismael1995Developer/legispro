"use client";

/**
 * Tipos de contexto para botões de agendamento
 */
export type AppointmentButtonContext =
  | "hero"
  | "header"
  | "footer"
  | "mobile-menu"
  | "cta-section"
  | "about-section"
  | "etapas-atendimento"
  | "atendimento-digital"
  | "service-page-header"
  | "service-page-cta"
  | "service-page-footer"
  | "virtual-secretary"
  | "other";

/**
 * Informações do botão de agendamento
 */
export interface AppointmentClickData {
  page_path: string;
  page_title: string;
  button_context: AppointmentButtonContext;
  button_variant?: "primary" | "secondary" | "outline";
  button_size?: "sm" | "md" | "lg";
  button_position?: string; // Ex: "top", "middle", "bottom"
  timestamp: string;
  user_agent?: string;
  referrer?: string;
}

/**
 * Rastreia clique em botão de agendamento no Google Analytics
 */
export function trackAppointmentClick(data: {
  context: AppointmentButtonContext;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  position?: string;
  customLabel?: string;
}) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") {
    return;
  }

  const pathname = window.location.pathname;
  const pageTitle = document.title;
  const timestamp = new Date().toISOString();

  // Preparar dados do evento
  const eventData: AppointmentClickData = {
    page_path: pathname,
    page_title: pageTitle,
    button_context: data.context,
    button_variant: data.variant,
    button_size: data.size,
    button_position: data.position,
    timestamp,
    user_agent: navigator.userAgent,
    referrer: document.referrer || undefined,
  };

  // Enviar evento customizado para Google Analytics
  window.gtag("event", "appointment_button_click", {
    event_category: "Engagement",
    event_label: `${data.context} - ${pathname}`,
    value: 1,
    // Parâmetros customizados (GA4)
    page_path: pathname,
    page_title: pageTitle,
    button_context: data.context,
    button_variant: data.variant || "primary",
    button_size: data.size || "lg",
    button_position: data.position || "unknown",
    click_timestamp: timestamp,
    custom_label: data.customLabel || "",
  });

  // Log adicional para debug (apenas em desenvolvimento)
  if (process.env.NODE_ENV === "development") {
    console.log("📊 Appointment Click Tracked:", eventData);
  }
}
