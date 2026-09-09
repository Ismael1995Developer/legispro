/**
 * Layout base reutilizável para e-mails do LegisPro (OSS-A4). JSX escrito à
 * mão com tabela + estilo inline — não `@react-email/components` (ver nota
 * de descontinuação em docs/legispro/oss/OSS_GROUP_A_ADOPTION.md) — é o
 * mesmo padrão que qualquer biblioteca de componentes de e-mail gera por
 * baixo dos panos, já que a maioria dos clientes de e-mail não suporta CSS
 * moderno (flexbox/grid) nem `<style>` externo com confiabilidade.
 *
 * Puro — nenhum segredo, nenhuma credencial de SMTP aqui (isso continua
 * 100% em src/lib/email/mailer.ts). Server-only: nunca renderizado no
 * client, só via `render()` (ver render.ts) antes do envio.
 */
import type { ReactNode } from "react";

const COLORS = {
  bg: "#f4f5f7",
  card: "#ffffff",
  text: "#1f2937",
  muted: "#6b7280",
  border: "#e5e7eb",
  brand: "#1e3a8a",
} as const;

export interface BaseLayoutProps {
  /** Texto de preview mostrado na caixa de entrada antes de abrir (preheader) — nunca dado sensível. */
  previewText: string;
  children: ReactNode;
}

export function BaseLayout({ previewText, children }: BaseLayoutProps) {
  return (
    <html lang="pt-BR">
      {/* eslint-disable-next-line @next/next/no-head-element -- não é uma
      página Next.js: isto vira um e-mail HTML autônomo via render() (OSS-A4),
      `next/head` não se aplica aqui. */}
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>LegisPro</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: COLORS.bg,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        }}
      >
        {/* Preheader — invisível no corpo, aparece só na prévia da caixa de entrada. */}
        <div
          style={{
            display: "none",
            overflow: "hidden",
            lineHeight: "1px",
            opacity: 0,
            maxHeight: 0,
            maxWidth: 0,
          }}
        >
          {previewText}
        </div>

        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: COLORS.bg, padding: "24px 0" }}
        >
          <tbody>
            <tr>
              <td align="center">
                {/* max-width via atributo width (não CSS) — melhor suporte em clientes de e-mail legados (Outlook desktop). */}
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: 480,
                    width: "100%",
                    backgroundColor: COLORS.card,
                    borderRadius: 8,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <tbody>
                    <tr>
                      <td style={{ padding: "24px 32px 8px" }}>
                        <span
                          style={{
                            fontSize: 20,
                            fontWeight: 700,
                            color: COLORS.brand,
                          }}
                        >
                          LegisPro
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          padding: "8px 32px 24px",
                          color: COLORS.text,
                          fontSize: 15,
                          lineHeight: "22px",
                        }}
                      >
                        {children}
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          padding: "16px 32px 24px",
                          borderTop: `1px solid ${COLORS.border}`,
                          color: COLORS.muted,
                          fontSize: 12,
                          lineHeight: "18px",
                        }}
                      >
                        LegisPro — plataforma de gestão jurídica multi-tenant da
                        LeadForge Digital. Este é um e-mail automático, não
                        responda diretamente.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
