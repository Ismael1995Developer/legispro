import Link from "next/link";
import { cn } from "@/lib/utils";

interface CTASaibaMaisProps {
  href: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "default" | "highlighted";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

export default function CTASaibaMais({
  href,
  className,
  children = "Saiba Mais",
  variant = "default",
  size = "md",
  onClick,
}: CTASaibaMaisProps) {
  const baseClasses =
    "block w-full text-center rounded-xl font-semibold transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1 mt-auto";

  const variantClasses = {
    default: "bg-primary text-white hover:bg-primary-dark",
    highlighted: "bg-primary text-white hover:bg-primary-dark",
  };

  const sizeClasses = {
    sm: "py-2 px-3 text-xs",
    md: "py-3 px-4 text-sm",
    lg: "py-4 px-6 text-base",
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
