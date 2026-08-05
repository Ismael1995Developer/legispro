import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  placeholder?: string;
  compact?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      children,
      className,
      compact = false,
      error,
      helperText,
      id,
      label,
      options,
      placeholder = "Selecione uma opção",
      required = false,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const selectId = id ?? generatedId;
    const descriptionId = error
      ? `${selectId}-error`
      : helperText
        ? `${selectId}-help`
        : undefined;

    return (
      <div className={cn("min-w-0", compact ? "w-auto" : "w-full")}>
        {label && (
          <label
            htmlFor={selectId}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            {label}
            {required && <span className="ml-1 text-red-700">*</span>}
          </label>
        )}
        <div className="relative min-w-0">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={descriptionId}
            className={cn(
              "block w-full appearance-none truncate rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-10 text-sm text-gray-800 shadow-sm transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500",
              compact && "min-h-8 py-1.5 text-xs",
              error && "border-red-600 focus:border-red-600 focus:ring-red-200",
              className,
            )}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options
              ? options.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={option.disabled}
                  >
                    {option.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
          />
        </div>
        {error ? (
          <p id={descriptionId} className="mt-1 text-sm text-red-700">
            {error}
          </p>
        ) : helperText ? (
          <p id={descriptionId} className="mt-1 text-sm text-gray-500">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);
Select.displayName = "Select";

export function FilterSelect(props: SelectProps) {
  return <Select compact {...props} />;
}
