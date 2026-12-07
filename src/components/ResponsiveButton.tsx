import React from "react";
import { useDevice } from "@/hooks/useDevice";
import { cn } from "@/lib/utils";

interface ResponsiveButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg" | "xl";
  fullWidth?: boolean;
  children: React.ReactNode;
}

export function ResponsiveButton({
  children,
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
  disabled,
  ...props
}: ResponsiveButtonProps) {
  const { isMobile } = useDevice();

  const baseClasses =
    "inline-flex items-center justify-center rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed font-normal";

  const variantClasses = {
    primary:
      "bg-primary text-white hover:bg-primary-dark focus:ring-primary/50 shadow-md hover:shadow-lg",
    secondary:
      "bg-secondary text-primary-dark hover:bg-secondary-dark focus:ring-secondary/50 shadow-md hover:shadow-lg",
    outline:
      "border-2 border-primary text-primary hover:bg-primary hover:text-white focus:ring-primary/50",
    ghost:
      "bg-transparent text-primary hover:bg-primary/10 focus:ring-primary/50",
  };

  const sizeClasses = {
    sm: isMobile ? "px-3 py-2 text-sm" : "px-4 py-2 text-sm",
    md: isMobile ? "px-4 py-3 text-base" : "px-6 py-3 text-base",
    lg: isMobile ? "px-6 py-4 text-lg" : "px-8 py-4 text-lg",
    xl: isMobile ? "px-8 py-5 text-xl" : "px-10 py-5 text-xl",
  };

  const widthClasses = fullWidth ? "w-full" : "w-auto";

  return (
    <button
      className={cn(
        baseClasses,
        variantClasses[variant],
        sizeClasses[size],
        widthClasses,
        className,
      )}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}

// Componente de botão com ícone responsivo
interface ResponsiveIconButtonProps extends Omit<
  ResponsiveButtonProps,
  "children"
> {
  icon: React.ReactNode;
  label: string;
  showLabel?: boolean;
}

export function ResponsiveIconButton({
  icon,
  label,
  showLabel = true,
  variant = "primary",
  size = "md",
  className,
  ...props
}: ResponsiveIconButtonProps) {
  const { isMobile } = useDevice();

  const shouldShowLabel = showLabel && !isMobile;

  const baseClasses =
    "inline-flex items-center justify-center rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed font-normal";

  const variantClasses = {
    primary:
      "bg-primary text-white hover:bg-primary-dark focus:ring-primary/50 shadow-md hover:shadow-lg",
    secondary:
      "bg-secondary text-primary-dark hover:bg-secondary-dark focus:ring-secondary/50 shadow-md hover:shadow-lg",
    outline:
      "border-2 border-primary text-primary hover:bg-primary hover:text-white focus:ring-primary/50",
    ghost:
      "bg-transparent text-primary hover:bg-primary/10 focus:ring-primary/50",
  };

  const sizeClasses = {
    sm: isMobile ? "p-2" : shouldShowLabel ? "px-3 py-2" : "p-2",
    md: isMobile ? "p-3" : shouldShowLabel ? "px-4 py-3" : "p-3",
    lg: isMobile ? "p-4" : shouldShowLabel ? "px-6 py-4" : "p-4",
    xl: isMobile ? "p-5" : shouldShowLabel ? "px-8 py-5" : "p-5",
  };

  return (
    <button
      className={cn(
        baseClasses,
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      aria-label={label}
      {...props}
    >
      <span className={cn(isMobile ? "text-lg" : "text-base")}>{icon}</span>
      {shouldShowLabel && (
        <span className="ml-2 text-sm font-medium">{label}</span>
      )}
    </button>
  );
}
