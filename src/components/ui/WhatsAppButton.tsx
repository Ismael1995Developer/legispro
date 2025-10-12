import Link from "next/link";
import { cn } from "@/lib/utils";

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
  phoneNumber = "555492143922",
  message = "Olá! Gostaria de agendar uma consulta.",
  className,
  children = "Falar no WhatsApp",
  variant = "primary",
  size = "lg",
  onClick,
}: WhatsAppButtonProps) {
  const baseClasses =
    "rounded-lg font-semibold transition-colors duration-200 inline-block text-center";

  const variantClasses = {
    primary:
      "border-2 border-white text-white hover:bg-white hover:text-primary-dark",
    secondary: "bg-green-600 text-white hover:bg-green-700",
    outline:
      "border-2 border-primary text-primary hover:bg-primary hover:text-white",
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

  if (onClick) {
    return (
      <button onClick={onClick} className={buttonClasses}>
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
    >
      {children}
    </Link>
  );
}
