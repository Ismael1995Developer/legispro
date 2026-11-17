/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // Classes de tom dos cartões de Configurações (módulo fora de components/app).
    "./src/lib/config/settings-items.ts",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Lato",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "Noto Sans",
          "sans-serif",
        ],
        serif: [
          "Lora",
          "ui-serif",
          "Georgia",
          "Cambria",
          "Times New Roman",
          "Times",
          "serif",
        ],
        display: ["Nunito", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: ["0.75rem", { lineHeight: "1rem" }],
        sm: ["0.875rem", { lineHeight: "1.25rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.125rem", { lineHeight: "1.75rem" }],
        xl: ["1.25rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem", { lineHeight: "2rem" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }],
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }],
        "5xl": ["3rem", { lineHeight: "1" }],
        "6xl": ["3.75rem", { lineHeight: "1" }],
        "7xl": ["4.5rem", { lineHeight: "1" }],
        "8xl": ["6rem", { lineHeight: "1" }],
        "9xl": ["8rem", { lineHeight: "1" }],
      },
      colors: {
        // Identidade do LegisPro (logo oficial). Fonte única:
        // src/config/brand.ts (BRAND_COLORS); brand-palette.test.ts compara.
        primary: {
          dark: "#0A1E42", // azul-marinho pressionado
          DEFAULT: "#0F2A5A", // azul-marinho ("Legis", pórtico)
          hover: "#1A3D7A", // hover levemente mais claro
          light: "#1D4E89", // azul do escudo
        },
        secondary: {
          // Dourado escuro: texto/foco dourado sobre fundo claro (AA)
          dark: "#8A6D12",
          DEFAULT: "#C9A227", // dourado ("Pro", balança)
          light: "#E3C766", // realce/hover sobre fundo escuro
        },
        legis: {
          navy: "#0F2A5A",
          "navy-hover": "#1A3D7A",
          "navy-dark": "#0A1E42",
          blue: "#1D4E89",
          gold: "#C9A227",
          "gold-light": "#E3C766",
          "gold-dark": "#8A6D12",
          green: "#1E7A3C",
          canvas: "#F7F8FA",
          ink: "#0F2A5A",
          muted: "#5B6B82",
          mist: "#B9C4D6",
        },
        neutral: {
          white: "#ffffff",
          cream: "#F7F8FA", // fundo claro da marca (era bege do site antigo)
          light: "#E8EEF7",
        },
        // shadcn/ui colors
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        error: "hsl(var(--error))",
        info: "hsl(var(--info))",
        disabled: "hsl(var(--disabled))",
        // Tokens semânticos do painel (ERP): vermelho institucional forte,
        // com hover/active/light/foreground próprios, e "danger" separado
        // para ações destrutivas (excluir/cancelar/estornar).
        "brand-primary": {
          DEFAULT: "hsl(var(--brand-primary))",
          hover: "hsl(var(--brand-primary-hover))",
          active: "hsl(var(--brand-primary-active))",
          light: "hsl(var(--brand-primary-light))",
          foreground: "hsl(var(--brand-primary-foreground))",
        },
        danger: {
          DEFAULT: "hsl(var(--danger))",
          hover: "hsl(var(--danger-hover))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [
    require("@tailwindcss/forms"),
    require("@tailwindcss/container-queries"),
    require("@tailwindcss/aspect-ratio"),
    require("@tailwindcss/typography"),
  ],
};
