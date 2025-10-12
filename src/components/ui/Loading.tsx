import React from "react";
import { clsx } from "clsx";

interface LoadingProps {
  size?: "sm" | "md" | "lg" | "xl";
  text?: string;
  className?: string;
}

export function Loading({ size = "md", text, className }: LoadingProps) {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-8 w-8",
    lg: "h-12 w-12",
    xl: "h-16 w-16",
  };

  return (
    <div
      className={clsx("flex flex-col items-center justify-center", className)}
    >
      <div
        className={clsx(
          "animate-spin rounded-full border-2 border-gray-300 border-t-blue-600",
          sizeClasses[size],
        )}
      />
      {text && <p className="mt-2 text-sm text-gray-600">{text}</p>}
    </div>
  );
}

export function LoadingPage({ text = "Carregando..." }: { text?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Loading size="xl" text={text} />
    </div>
  );
}

export function LoadingCard({ text = "Carregando..." }: { text?: string }) {
  return (
    <div className="bg-white p-8 rounded-lg shadow">
      <Loading size="lg" text={text} />
    </div>
  );
}
