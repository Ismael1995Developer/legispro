import Link from "next/link";
import { cn } from "@/lib/utils";
import { APPOINTMENT_LINK } from "@/config/lawyer";

interface AgendarConsultaButtonProps {
  href?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

export default function AgendarConsultaButton({
  href = APPOINTMENT_LINK,
  className,
  children = "Agendar Consulta",
  variant = "primary",
  size = "lg",
  onClick,
}: AgendarConsultaButtonProps) {
  const baseClasses =
    "rounded-lg font-bold transition-all duration-300 inline-block text-center";

  const variantClasses = {
    primary:
      "bg-primary text-white hover:bg-primary-dark active:bg-primary-dark/90",
    secondary:
      "bg-white text-black hover:bg-gray-50 active:bg-gray-100 border-2 border-white",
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

  if (onClick) {
    return (
      <button onClick={onClick} className={buttonClasses}>
        {children}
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
        className={buttonClasses}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={buttonClasses}>
      {children}
    </Link>
  );
}
