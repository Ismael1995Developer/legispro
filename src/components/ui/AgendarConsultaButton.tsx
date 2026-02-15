"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import {
  trackAppointmentClick,
  type AppointmentButtonContext,
} from "@/lib/analytics";
import { getAppointmentButtonText } from "@/lib/appointment-button-texts";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { usePathname } from "next/navigation";

interface AgendarConsultaButtonProps {
  href?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  trackingContext?: AppointmentButtonContext;
  trackingPosition?: string;
  trackingLabel?: string;
  // Novo: permite desabilitar texto automático
  useDefaultText?: boolean;
}

export default function AgendarConsultaButton({
  href = APPOINTMENT_LINK,
  className,
  children,
  variant = "primary",
  size = "lg",
  onClick,
  trackingContext = "other",
  trackingPosition,
  trackingLabel,
  useDefaultText = false,
}: AgendarConsultaButtonProps) {
  const { trackAppointment } = useBehaviorTracking();
  const pathname = usePathname();

  const baseClasses =
    "rounded-lg font-bold transition-all duration-300 inline-block text-center";

  const variantClasses = {
    primary:
      "bg-primary text-white hover:bg-primary-dark active:bg-primary-dark/90",
    secondary:
      "bg-white text-primary-dark hover:bg-gray-50 active:bg-gray-100 border-2 border-primary/60",
    outline:
      "border-2 border-primary text-primary-dark hover:bg-primary hover:text-white",
  };

  const sizeClasses = {
    sm: "px-4 py-2 text-sm",
    md: "px-6 py-3 text-base",
    lg: "px-8 py-4 text-lg",
  };

  const buttonClasses = cn(
    baseClasses,
    variantClasses[variant],
    sizeClasses[size],
    className,
  );

  // Selecionar texto persuasivo se children não foi fornecido
  const buttonText =
    children ||
    (useDefaultText
      ? "Agendar Consulta"
      : getAppointmentButtonText(trackingContext, trackingPosition));

  // Função para rastrear clique
  const handleClick = () => {
    // Rastrear no Google Analytics
    trackAppointmentClick({
      context: trackingContext,
      variant,
      size,
      position: trackingPosition,
      customLabel:
        trackingLabel ||
        (typeof buttonText === "string" ? buttonText : undefined),
    });

    // Rastrear no sistema de behavior intelligence
    trackAppointment({
      origin: pathname || window.location.pathname,
      label:
        trackingLabel ||
        (typeof buttonText === "string" ? buttonText : "agendar-consulta"),
      elementType: href.startsWith("http") ? "link" : "button",
    });

    // Executar onClick customizado se fornecido
    if (onClick) {
      onClick();
    }
  };

  if (onClick) {
    return (
      <button onClick={handleClick} className={buttonClasses}>
        {buttonText}
      </button>
    );
  }

  // Se for link externo (Google Calendar), usar <a> ao invés de <Link>
  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={buttonClasses}
      >
        {buttonText}
      </a>
    );
  }

  return (
    <Link href={href} onClick={handleClick} className={buttonClasses}>
      {buttonText}
    </Link>
  );
}
