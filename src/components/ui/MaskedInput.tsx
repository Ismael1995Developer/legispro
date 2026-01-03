import React, { forwardRef, useEffect, useRef, useState } from "react";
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
  // Props para React Hook Form
  ref?: React.Ref<HTMLInputElement>;
}

// Função para aplicar máscara
const applyMask = (value: string, mask: string): string => {
  if (!mask) return value || "";
  if (!value) return "";

  // Remove todos os caracteres não numéricos do valor digitado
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
    // ID determinístico e estável (evita hydration mismatch):
    // 1) usa `id` explícito (se fornecido)
    // 2) caso contrário, deriva do `name` (React Hook Form fornece `name`)
    // 3) fallback fixo
    const inputId = React.useMemo(() => {
      if (id) return id;
      if (name) return `masked-input-${name}`;
      return "masked-input-field";
    }, [id, name]);

    // Estado interno para controlar o valor exibido durante a digitação
    // Inicializar com o valor atual para evitar diferenças de hidratação
    const getInitialValue = () => {
      if (!mask) return value || "";
      if (!value) return "";
      const currentDigits = value.replace(/\D/g, "");
      if (!currentDigits) return "";
      return applyMask(currentDigits, mask);
    };

    const [internalValue, setInternalValue] = useState(() => getInitialValue());
    const [isFocused, setIsFocused] = useState(false);
    const internalValueRef = useRef(internalValue);

    // Manter referência do valor interno
    useEffect(() => {
      internalValueRef.current = internalValue;
    }, [internalValue]);

    // Sincroniza o valor externo com o estado interno apenas quando não está focado
    useEffect(() => {
      if (isFocused) return; // Não atualizar durante a digitação
      if (value === undefined || value === null) return; // Sem valor externo, mantém o interno

      // Se o valor externo é string vazia, mas o estado interno já tem algo,
      // mantemos o interno para evitar “limpar” o que o usuário digitou.
      if (value === "" && internalValueRef.current) return;

      if (!mask) {
        setInternalValue(value || "");
        return;
      }

      if (!value) {
        setInternalValue("");
        return;
      }

      // Extrai apenas os dígitos do valor atual
      const currentDigits = value.replace(/\D/g, "");

      // Se não há dígitos, retorna vazio
      if (!currentDigits) {
        setInternalValue("");
        return;
      }

      // Aplica a máscara baseado apenas nos dígitos
      setInternalValue(applyMask(currentDigits, mask));
    }, [value, mask, isFocused]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputValue = e.target.value;

      if (mask) {
        // Aplica a máscara ao valor digitado
        const maskedValue = applyMask(inputValue, mask);

        // Atualiza o estado interno imediatamente para feedback visual
        setInternalValue(maskedValue);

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
        setInternalValue(inputValue);
        onChange?.(e);
      }
    };

    const handleFocus = () => {
      setIsFocused(true);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);
      onBlur?.(e);
    };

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
          {...props}
          ref={ref}
          id={inputId}
          name={name}
          type="text"
          inputMode="tel"
          value={internalValue || ""}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          suppressHydrationWarning
          className={clsx(
            "w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors",
            error && "border-red-500 focus:ring-red-500 focus:border-red-500",
            disabled && "bg-gray-50 text-gray-500 cursor-not-allowed",
            className,
          )}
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
