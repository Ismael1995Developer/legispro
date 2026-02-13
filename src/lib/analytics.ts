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
  | "city-page-hero"
  | "city-page-cta"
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
  city?: string;
  citySlug?: string;
}) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") {
    return;
  }

  const pathname = window.location.pathname;
  const pageTitle = document.title;
  const timestamp = new Date().toISOString();

  // Extrair cidade do pathname se estiver em página de cidade
  let detectedCity = data.city;
  let detectedCitySlug = data.citySlug;

  if (!detectedCity && pathname.startsWith("/atuacao/")) {
    const slug = pathname.replace("/atuacao/", "").split("/")[0];
    detectedCitySlug = slug;
    // Tentar extrair nome da cidade do título da página
    const titleMatch = pageTitle.match(/em\s+([^|]+)/);
    if (titleMatch) {
      detectedCity = titleMatch[1].trim();
    }
  }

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
    event_label: `${data.context} - ${pathname}${detectedCity ? ` - ${detectedCity}` : ""}`,
    value: 1,
    // Parâmetros customizados (GA4)
    page_path: pathname,
    page_title: pageTitle,
    button_context: data.context,
    button_variant: data.variant || "primary",
    button_size: data.size || "lg",
    button_position: data.position || "unknown",
    click_timestamp: timestamp,
    custom_label: data.customLabel || detectedCity || "",
    city: detectedCity || "",
    city_slug: detectedCitySlug || "",
  });

  // Log adicional para debug (apenas em desenvolvimento)
  if (process.env.NODE_ENV === "development") {
    console.log("📊 Appointment Click Tracked:", {
      ...eventData,
      city: detectedCity,
      city_slug: detectedCitySlug,
    });
  }
}
