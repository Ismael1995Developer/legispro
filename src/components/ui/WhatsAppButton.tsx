"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { usePathname } from "next/navigation";

interface WhatsAppButtonProps {
  phoneNumber?: string;
  message?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

export default function WhatsAppButton({
  phoneNumber = "5554992143922",
  message = "Olá! Gostaria de agendar uma consulta.",
  className,
  children = "Falar no WhatsApp",
  variant = "primary",
  size = "lg",
  onClick,
}: WhatsAppButtonProps) {
  const { trackWhatsApp } = useBehaviorTracking();
  const pathname = usePathname();

  const baseClasses =
    "rounded-lg font-semibold transition-colors duration-200 inline-block text-center";

  const variantClasses = {
    primary:
      "border-2 border-white text-white hover:bg-white hover:text-primary-dark",
    secondary: "bg-primary text-white hover:bg-primary-dark",
    outline: "bg-primary text-white hover:bg-primary-dark",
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

  const whatsappUrl = `https://wa.me/${phoneNumber}${message ? `?text=${encodeURIComponent(message)}` : ""}`;

  const handleClick = () => {
    // Rastrear clique no WhatsApp
    trackWhatsApp({
      origin: pathname || window.location.pathname,
      label: typeof children === "string" ? children : "whatsapp-button",
      elementType: onClick ? "button" : "link",
    });

    if (onClick) {
      onClick();
    }
  };

  if (onClick) {
    return (
      <button onClick={handleClick} className={buttonClasses}>
        {children}
      </button>
    );
  }

  return (
    <Link
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClasses}
      onClick={handleClick}
    >
      {children}
    </Link>
  );
}
