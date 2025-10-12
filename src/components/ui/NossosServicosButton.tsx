import Link from "next/link";
import { cn } from "@/lib/utils";

interface NossosServicosButtonProps {
  href?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "text";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

export default function NossosServicosButton({
  href = "/servicos",
  className,
  children = "Nossos Serviços",
  variant = "primary",
  size = "lg",
  onClick,
}: NossosServicosButtonProps) {
  const baseClasses =
    "rounded-lg font-bold transition-all duration-300 inline-block text-center";

  const variantClasses = {
    primary: "bg-primary text-white hover:bg-primary-dark active:bg-primary",
    secondary:
      "bg-white text-black hover:bg-gray-50 active:bg-white border-2 border-white",
    outline:
      "border-2 border-white text-white hover:bg-white hover:text-black active:bg-gray-100",
    text: "text-white hover:text-secondary transition-all duration-300 py-2",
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

  return (
    <Link href={href} className={buttonClasses}>
      {children}
    </Link>
  );
}
