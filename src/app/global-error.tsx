"use client";

/**
 * Feature-031.6 — último recurso: erro no layout raiz (o `error.tsx` do painel
 * não o alcança). Substitui o documento inteiro, então precisa de `<html>` e
 * `<body>` e de estilo inline (o CSS global pode nem ter carregado).
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          margin: 0,
          background: "#f9fafb",
          color: "#111827",
        }}
      >
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>
            O sistema está indisponível no momento
          </h1>
          <p style={{ fontSize: 14, color: "#4b5563", margin: "0 0 16px" }}>
            Tente novamente em instantes. Se o problema continuar, avise o
            suporte.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "none",
              background: "#14345a",
              color: "#ffffff",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Tentar de novo
          </button>
        </div>
      </body>
    </html>
  );
}
