import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Testes unitários do ERP (Fase C+). Ambiente node — os testes atuais são de
// lógica pura (sem DB nem DOM). O alias "@" espelha o paths do tsconfig.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // tsconfig.json usa "jsx": "preserve" de propósito (Next.js aplica a
  // própria transformação JSX no build via SWC, fora do TypeScript) — mas
  // o esbuild do Vitest respeita esse "preserve" e não transforma nada,
  // então qualquer .tsx importado por um teste (ex.: templates de e-mail,
  // OSS-A4) quebra em runtime com "React is not defined". Sobrescreve só
  // aqui, só para o esbuild do Vitest — não afeta o build de produção.
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.ts"],
  },
});
