import * as React from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  className,
  onChange,
  options,
  value,
  iconOnlyOnMobile = false,
}: {
  ariaLabel: string;
  /** Abaixo de `sm`, só o ícone (o rótulo continua para leitores de tela). */
  iconOnlyOnMobile?: boolean;
  className?: string;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  value: T;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex max-w-full overflow-x-auto rounded-lg border border-gray-200 bg-white p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            title={iconOnlyOnMobile ? option.label : undefined}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
              selected
                ? "bg-primary text-white shadow-sm"
                : "text-gray-700 hover:bg-gray-100 hover:text-gray-950",
            )}
          >
            {option.icon}
            <span
              className={
                iconOnlyOnMobile && option.icon
                  ? "sr-only sm:not-sr-only"
                  : undefined
              }
            >
              {option.label}
            </span>
            {option.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px]",
                  selected
                    ? "bg-white/20 text-white"
                    : "bg-gray-100 text-gray-600",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
