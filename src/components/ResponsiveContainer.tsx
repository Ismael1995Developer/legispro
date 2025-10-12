import React from "react";
import { useDevice } from "@/hooks/useDevice";
import { cn } from "@/lib/utils";

interface ResponsiveContainerProps {
  children: React.ReactNode;
  className?: string;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "full";
  padding?: "none" | "sm" | "md" | "lg" | "xl";
  spacing?: "none" | "sm" | "md" | "lg" | "xl";
}

export function ResponsiveContainer({
  children,
  className,
  maxWidth = "xl",
  padding = "md",
  spacing = "md",
}: ResponsiveContainerProps) {
  const { isMobile } = useDevice();

  const maxWidthClasses = {
    sm: "max-w-2xl",
    md: "max-w-4xl",
    lg: "max-w-6xl",
    xl: "max-w-7xl",
    "2xl": "max-w-8xl",
    full: "max-w-full",
  };

  const paddingClasses = {
    none: "",
    sm: isMobile ? "px-2" : "px-4 sm:px-6",
    md: isMobile ? "px-3" : "px-4 sm:px-6 lg:px-8",
    lg: isMobile ? "px-4" : "px-6 sm:px-8 lg:px-12",
    xl: isMobile ? "px-6" : "px-8 sm:px-12 lg:px-16",
  };

  const spacingClasses = {
    none: "",
    sm: isMobile ? "space-y-2" : "space-y-4",
    md: isMobile ? "space-y-4" : "space-y-6 lg:space-y-8",
    lg: isMobile ? "space-y-6" : "space-y-8 lg:space-y-12",
    xl: isMobile ? "space-y-8" : "space-y-12 lg:space-y-16",
  };

  return (
    <div
      className={cn(
        "mx-auto",
        maxWidthClasses[maxWidth],
        paddingClasses[padding],
        spacingClasses[spacing],
        className,
      )}
    >
      {children}
    </div>
  );
}

// Componente para grid responsivo
interface ResponsiveGridProps {
  children: React.ReactNode;
  className?: string;
  cols?: {
    mobile?: number;
    tablet?: number;
    desktop?: number;
  };
  gap?: "sm" | "md" | "lg" | "xl";
}

export function ResponsiveGrid({
  children,
  className,
  cols = { mobile: 1, tablet: 2, desktop: 3 },
  gap = "md",
}: ResponsiveGridProps) {
  const { isMobile, isTablet } = useDevice();

  const gapClasses = {
    sm: "gap-2 sm:gap-4",
    md: "gap-4 sm:gap-6",
    lg: "gap-6 sm:gap-8",
    xl: "gap-8 sm:gap-12",
  };

  const getGridCols = () => {
    if (isMobile) return `grid-cols-${cols.mobile}`;
    if (isTablet) return `grid-cols-${cols.tablet}`;
    return `grid-cols-${cols.desktop}`;
  };

  return (
    <div className={cn("grid", getGridCols(), gapClasses[gap], className)}>
      {children}
    </div>
  );
}

// Componente para texto responsivo
interface ResponsiveTextProps {
  children: React.ReactNode;
  className?: string;
  size?: {
    mobile?: string;
    tablet?: string;
    desktop?: string;
  };
}

export function ResponsiveText({
  children,
  className,
  size = { mobile: "text-sm", tablet: "text-base", desktop: "text-lg" },
}: ResponsiveTextProps) {
  const { isMobile, isTablet } = useDevice();

  const getTextSize = () => {
    if (isMobile) return size.mobile;
    if (isTablet) return size.tablet;
    return size.desktop;
  };

  return <span className={cn(getTextSize(), className)}>{children}</span>;
}
