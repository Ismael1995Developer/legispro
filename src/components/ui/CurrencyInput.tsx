import React, { useState, useEffect } from "react";
import { clsx } from "clsx";
import { parsePastedAmount } from "@/lib/money";

interface CurrencyInputProps {
  label?: string;
  error?: string;
  required?: boolean;
  className?: string;
  id?: string;
  value?: number;
  onChange?: (value: number) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function CurrencyInput({
  label,
  error,
  required = false,
  className,
  id,
  value = 0,
  onChange,
  placeholder = "R$ 0,00",
  disabled = false,
}: CurrencyInputProps) {
  const [displayValue, setDisplayValue] = useState("");
  const inputId =
    id || `currency-input-${Math.random().toString(36).substr(2, 9)}`;

  // Formatar valor para exibição
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  // Converter string formatada para número
  const parseCurrency = (formatted: string): number => {
    const cleaned = formatted
      .replace(/[^\d,]/g, "") // Remove tudo exceto dígitos e vírgula
      .replace(",", "."); // Substitui vírgula por ponto

    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Atualizar display quando value prop muda
  useEffect(() => {
    if (value !== undefined) {
      setDisplayValue(formatCurrency(value));
    }
  }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;

    // Se o campo estiver vazio, definir como zero
    if (inputValue === "" || inputValue === "R$ ") {
      setDisplayValue("R$ 0,00");
      onChange?.(0);
      return;
    }

    // Remover formatação existente para trabalhar apenas com números
    const numbersOnly = inputValue.replace(/\D/g, "");

    if (numbersOnly === "") {
      setDisplayValue("R$ 0,00");
      onChange?.(0);
      return;
    }

    // Converter para número (dividir por 100 para considerar centavos)
    const numericValue = parseInt(numbersOnly) / 100;

    // Formatar e atualizar display
    const formatted = formatCurrency(numericValue);
    setDisplayValue(formatted);

    // Notificar mudança
    onChange?.(numericValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Nunca interceptar atalhos com Ctrl/Cmd (copiar, colar, selecionar
    // tudo…): sem isso, o keydown do "v" em Ctrl+V era bloqueado abaixo e o
    // Ctrl+V parava de funcionar no campo.
    if (e.ctrlKey || e.metaKey) {
      return;
    }

    // Permitir teclas de navegação e controle
    const allowedKeys = [
      "Backspace",
      "Delete",
      "Tab",
      "Escape",
      "Enter",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
      "Control",
      "Meta",
      "Alt",
    ];

    if (allowedKeys.includes(e.key)) {
      return;
    }

    // Permitir apenas números
    if (!/\d/.test(e.key)) {
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    const parsed = parsePastedAmount(pasted);
    if (Number.isNaN(parsed)) return;
    e.preventDefault();
    const formatted = formatCurrency(parsed);
    setDisplayValue(formatted);
    onChange?.(parsed);
  };

  const handleBlur = () => {
    // Garantir formatação correta ao perder foco
    const numericValue = parseCurrency(displayValue);
    setDisplayValue(formatCurrency(numericValue));
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    // Selecionar tudo ao focar para facilitar edição
    e.target.select();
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
      <div className="relative">
        <input
          id={inputId}
          type="text"
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={handleBlur}
          onFocus={handleFocus}
          placeholder={placeholder}
          disabled={disabled}
          className={clsx(
            "w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary transition-colors",
            error && "border-danger focus:ring-danger/25 focus:border-danger",
            disabled && "bg-gray-50 text-gray-500 cursor-not-allowed",
            className,
          )}
        />
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
