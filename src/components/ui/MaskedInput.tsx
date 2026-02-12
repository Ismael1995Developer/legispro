import React, { forwardRef, useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";

export interface MaskedInputProps {
  label?: string;
  error?: string;
  required?: boolean;
  className?: string;
  id?: string;
  placeholder?: string;
  mask?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  name?: string;
  disabled?: boolean;
}

// Função para aplicar máscara
const applyMask = (value: string, mask: string): string => {
  if (!mask) return value || "";
  if (!value) return "";

  // Remove todos os caracteres não numéricos
  const cleanValue = value.replace(/\D/g, "");

  // Se não há números, retorna string vazia
  if (!cleanValue) return "";

  let maskedValue = "";
  let valueIndex = 0;

  // Aplica a máscara caractere por caractere
  for (let i = 0; i < mask.length && valueIndex < cleanValue.length; i++) {
    if (mask[i] === "9") {
      // Substitui '9' por um dígito
      maskedValue += cleanValue[valueIndex];
      valueIndex++;
    } else {
      // Mantém o caractere da máscara (pontos, traços, etc.)
      maskedValue += mask[i];
    }
  }

  return maskedValue;
};

// Função para remover máscara (disponível para uso futuro)
export const removeMask = (value: string): string => {
  return value.replace(/\D/g, "");
};

export const MaskedInput = forwardRef<HTMLInputElement, MaskedInputProps>(
  (
    {
      label,
      error,
      required = false,
      className,
      id,
      placeholder,
      mask,
      value,
      onChange,
      onBlur,
      name,
      disabled = false,
      ...props
    },
    ref,
  ) => {
    const isControlled = value !== undefined;

    const inputId =
      id || `masked-input-${Math.random().toString(36).substr(2, 9)}`;

    const [internalValue, setInternalValue] = useState<string>(value ?? "");

    // Se o componente for controlado, espelhar mudanças externas no estado interno
    useEffect(() => {
      if (isControlled) setInternalValue(value ?? "");
    }, [isControlled, value]);

    const rawValue = isControlled ? (value ?? "") : internalValue;

    const displayValue = useMemo(() => {
      if (!mask) return rawValue;
      return applyMask(rawValue, mask);
    }, [mask, rawValue]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputValue = e.target.value;

      if (mask) {
        const maskedValue = applyMask(inputValue, mask);

        // Mantém o input digitável mesmo quando não há `value` (ex: react-hook-form com register)
        if (!isControlled) setInternalValue(maskedValue);

        // Criar um novo evento com o valor mascarado
        const maskedEvent = {
          ...e,
          target: {
            ...e.target,
            value: maskedValue,
          },
        };
        onChange?.(maskedEvent);
      } else {
        if (!isControlled) setInternalValue(inputValue);
        onChange?.(e);
      }
    };

    // Removido handleKeyDown para permitir entrada livre de números

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            {label}
            {required && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          name={name}
          type="text"
          value={displayValue}
          onChange={handleChange}
          onBlur={onBlur}
          placeholder={placeholder}
          disabled={disabled}
          inputMode={mask ? "numeric" : undefined}
          className={clsx(
            "w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors",
            error && "border-red-500 focus:ring-red-500 focus:border-red-500",
            disabled && "bg-gray-50 text-gray-500 cursor-not-allowed",
            className,
          )}
          {...props}
        />
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
    );
  },
);

MaskedInput.displayName = "MaskedInput";

// Máscaras pré-definidas
export const masks = {
  cpf: "999.999.999-99",
  cnpj: "99.999.999/9999-99",
  phone: "(99) 9999-9999",
  cellphone: "(99) 99999-9999",
  cep: "99999-999",
  rg: "99.999.999-9",
  cnh: "999999999999",
  oab: "999999",
  process_number: "9999999-99.9999.9.99.9999",
  date: "99/99/9999",
  time: "99:99",
};
