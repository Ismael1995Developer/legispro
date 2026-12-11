import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Desabilitar regras que podem causar problemas
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "react/no-unescaped-entities": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "@next/next/no-img-element": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "build/**",
      "public/**",
      "*.config.js",
      "*.config.ts",
      "scripts/**",
      "next-env.d.ts",
      // Skill de dev-tool do Claude Code (UI/UX Pro Max) — não versionado
      // (CONS-03, docs/legispro/adr/ADR-0001-ui-ux-pro-max-devtool-strategy.md),
      // mas presente em disco para quem instalou localmente via
      // `npx ui-ux-pro-max-cli init`. Nunca código do produto — sem isto,
      // `npm run lint` local falha com erros de um pacote de terceiros que
      // o CI (checkout limpo, sem o diretório gitignored) nunca vê.
      ".claude/**",
      ".tmp-landing-preview/**",
    ],
  },
];

export default eslintConfig;
