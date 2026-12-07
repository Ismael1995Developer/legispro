import React from "react";
import { MaskedInput, MaskedInputProps, masks } from "./MaskedInput";

interface MaskedInputRHFProps extends Omit<
  MaskedInputProps,
  "value" | "onChange" | "onBlur"
> {
  // Props específicas do React Hook Form
  name?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  value?: string;
}

export const MaskedInputRHF = React.forwardRef<
  HTMLInputElement,
  MaskedInputRHFProps
>(({ name, onChange, onBlur, value, ...props }, ref) => {
  return (
    <MaskedInput
      {...props}
      name={name}
      value={value || ""}
      onChange={onChange}
      onBlur={onBlur}
      ref={ref}
    />
  );
});

MaskedInputRHF.displayName = "MaskedInputRHF";

// Re-exportar as máscaras
export { masks };
