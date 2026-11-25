import type { ButtonHTMLAttributes, CSSProperties } from "react";

type SwitchProps = {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Quando desligado, o controle é um link para o checkout. */
  href?: string;
  /** Verde quando ligado. O padrão é o azul-marinho da marca. */
  tone?: "primary" | "success";
  label?: string;
} & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange" | "role" | "type" | "children"
>;

const TRACK: CSSProperties = {
  width: 46,
  height: 26,
  minWidth: 46,
  minHeight: 26,
  padding: 3,
  borderRadius: 999,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "flex-start",
  boxSizing: "border-box",
  flexShrink: 0,
  opacity: 1,
  lineHeight: 0,
};

/**
 * Interruptor. Cores e posição vão no estilo inline: as regras globais de
 * botão (mínimo de 44px, opacidade no hover e fundo branco que some)
 * espremiam o círculo na trilha.
 */
export default function Switch({
  checked,
  onCheckedChange,
  href,
  tone = "primary",
  label,
  disabled,
  id,
  className = "",
  onClick,
  style,
  ...rest
}: SwitchProps) {
  const onColor = tone === "success" ? "#059669" : "#0F2A5A";
  const trackStyle: CSSProperties = {
    ...TRACK,
    backgroundColor: checked ? onColor : "#E5E7EB",
    border: checked ? "1px solid transparent" : "1px solid #CBD5E1",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
    ...style,
  };
  const knobStyle: CSSProperties = {
    width: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px rgba(15, 42, 90, 0.35)",
    transform: checked ? "translateX(20px)" : "translateX(0px)",
    display: "block",
    flex: "0 0 18px",
    border: "0",
  };
  const classNames = `legis-switch bg-legis ${className}`.trim();

  if (href && !checked && !disabled) {
    return (
      <a
        href={href}
        id={id}
        role="switch"
        aria-checked={false}
        aria-label={label}
        data-state="off"
        data-tone={tone}
        className={classNames}
        style={trackStyle}
      >
        <span style={knobStyle} />
      </a>
    );
  }

  return (
    <button
      {...rest}
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-state={checked ? "on" : "off"}
      data-tone={tone}
      disabled={disabled}
      className={classNames}
      style={trackStyle}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || disabled) return;
        onCheckedChange?.(!checked);
      }}
    >
      <span style={knobStyle} />
    </button>
  );
}
