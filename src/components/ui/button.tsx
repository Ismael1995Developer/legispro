import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  // Foco dourado: `secondary-dark` sobre fundo claro (o dourado da marca não
  // atinge 3:1 sobre branco); `ghostInverse` usa o dourado pleno sobre o
  // azul-marinho.
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-white shadow-sm hover:bg-primary-hover active:bg-primary-dark",
        /** Destaque/CTA: dourado com texto azul-marinho (5,8:1). */
        accent:
          "bg-secondary text-primary shadow-sm hover:bg-secondary-light active:bg-secondary",
        secondary:
          "border border-gray-200 bg-gray-100 text-gray-900 hover:bg-gray-200 active:bg-gray-300",
        outline:
          "border border-primary bg-white text-primary hover:bg-primary hover:text-white active:bg-primary-dark active:text-white",
        ghost:
          "bg-transparent text-gray-700 hover:bg-gray-100 hover:text-gray-950 active:bg-gray-200",
        /** Ghost sobre superfície azul-marinho (sidebar, topbar). */
        ghostInverse:
          "bg-transparent text-legis-mist hover:bg-white/10 hover:text-white active:bg-white/15 focus-visible:ring-secondary focus-visible:ring-offset-primary",
        danger:
          "border-2 border-white bg-danger text-white shadow-sm hover:border-white hover:bg-danger-hover active:border-white active:bg-danger-hover",
        link: "min-h-0 rounded-none p-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "min-h-8 px-3 py-1.5 text-sm",
        md: "px-4 py-2 text-sm",
        lg: "min-h-12 px-6 py-3 text-base",
        icon: "h-10 w-10 min-h-10 p-0",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      fullWidth: false,
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  selected?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      asChild = false,
      children,
      className,
      disabled,
      fullWidth,
      leftIcon,
      loading = false,
      rightIcon,
      selected,
      size,
      type = "button",
      variant,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    const content = (
      <>
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
        ) : (
          leftIcon
        )}
        {children}
        {!loading && rightIcon}
      </>
    );

    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, fullWidth }), className)}
        disabled={asChild ? undefined : disabled || loading}
        aria-busy={loading || undefined}
        aria-pressed={selected === undefined ? undefined : selected}
        {...props}
      >
        {asChild ? children : content}
      </Comp>
    );
  },
);
Button.displayName = "Button";
