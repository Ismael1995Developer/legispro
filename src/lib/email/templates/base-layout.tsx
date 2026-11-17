/**
 * Layout base reutilizável para e-mails do LegisPro (OSS-A4). JSX escrito à
 * mão com tabela + estilo inline — não `@react-email/components` (ver nota
 * de descontinuação em docs/legispro/oss/OSS_GROUP_A_ADOPTION.md) — é o
 * mesmo padrão que qualquer biblioteca de componentes de e-mail gera por
 * baixo dos panos, já que a maioria dos clientes de e-mail não suporta CSS
 * moderno (flexbox/grid) nem `<style>` externo com confiabilidade.
 *
 * Visual (Feature-037 da LeadForge): filete dourado, logo oficial no topo do
 * cartão, título em azul-marinho e rodapé discreto — cores de
 * `src/config/brand.ts`. O logo é imagem hospedada (`SITE_URL/brand/logo.png`),
 * nunca anexo; com imagens bloqueadas, o `alt` mostra "LegisPro".
 *
 * Puro — nenhum segredo, nenhuma credencial de SMTP aqui (isso continua
 * 100% em src/lib/email/mailer.ts). Server-only: nunca renderizado no
 * client, só via `render()` (ver render.ts) antes do envio.
 */
import type { ReactNode } from "react";
import { BRAND, BRAND_COLORS } from "@/config/brand";
import { env } from "@/config/env";

export const EMAIL_COLORS = {
  bg: BRAND_COLORS.canvas,
  card: "#ffffff",
  text: "#1f2937",
  muted: BRAND_COLORS.muted,
  border: "#e5e7eb",
  brand: BRAND_COLORS.navy,
  gold: BRAND_COLORS.gold,
  goldText: BRAND_COLORS.goldDark,
  goldSoft: "#FBF7EA",
} as const;

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Logo com URL absoluta (e-mail não resolve caminho relativo). */
export function emailLogoUrl(siteUrl: string = env.SITE_URL): string {
  return `${siteUrl.replace(/\/+$/, "")}${BRAND.logo}`;
}

export interface BaseLayoutProps {
  /** Texto de preview mostrado na caixa de entrada antes de abrir (preheader) — nunca dado sensível. */
  previewText: string;
  /** Título em destaque no topo do cartão (opcional). */
  title?: string;
  children: ReactNode;
  /** URL do logo; padrão `SITE_URL/brand/logo.png`. */
  logoUrl?: string;
}

export function BaseLayout({
  previewText,
  title,
  children,
  logoUrl,
}: BaseLayoutProps) {
  return (
    <html lang="pt-BR">
      {/* eslint-disable-next-line @next/next/no-head-element -- não é uma
      página Next.js: isto vira um e-mail HTML autônomo via render() (OSS-A4),
      `next/head` não se aplica aqui. */}
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <title>LegisPro</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: EMAIL_COLORS.bg,
          fontFamily: FONT,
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
          style={{ backgroundColor: EMAIL_COLORS.bg, padding: "32px 12px" }}
        >
          <tbody>
            <tr>
              <td align="center">
                {/* max-width via estilo + width 100%: fluido no celular, limitado no desktop. */}
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: 560,
                    width: "100%",
                    backgroundColor: EMAIL_COLORS.card,
                    borderRadius: 16,
                    border: `1px solid ${EMAIL_COLORS.border}`,
                    borderCollapse: "separate",
                    overflow: "hidden",
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          height: 5,
                          lineHeight: "5px",
                          fontSize: 0,
                          backgroundColor: EMAIL_COLORS.gold,
                        }}
                      >
                        &nbsp;
                      </td>
                    </tr>
                    <tr>
                      <td
                        align="center"
                        style={{
                          padding: "24px 32px 16px",
                          borderBottom: "1px solid #eef0f4",
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- e-mail HTML: next/image não existe fora do navegador. */}
                        <img
                          src={logoUrl ?? emailLogoUrl()}
                          width={140}
                          height={105}
                          alt="LegisPro"
                          style={{
                            display: "inline-block",
                            border: 0,
                            width: 140,
                            height: "auto",
                            maxWidth: "100%",
                          }}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          padding: "32px 32px 28px",
                          color: EMAIL_COLORS.text,
                          fontSize: 15,
                          lineHeight: "24px",
                        }}
                      >
                        {title ? (
                          <h1
                            style={{
                              margin: "0 0 18px",
                              fontSize: 24,
                              lineHeight: "31px",
                              fontWeight: 700,
                              color: EMAIL_COLORS.brand,
                            }}
                          >
                            {title}
                          </h1>
                        ) : null}
                        {children}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{ maxWidth: 560, width: "100%" }}
                >
                  <tbody>
                    <tr>
                      <td
                        align="center"
                        style={{
                          padding: "20px 16px 0",
                          color: EMAIL_COLORS.muted,
                          fontSize: 12,
                          lineHeight: "18px",
                        }}
                      >
                        <strong style={{ color: EMAIL_COLORS.brand }}>
                          LegisPro · um produto LeadForge Digital
                        </strong>
                        <br />
                        Este é um e-mail automático, não responda diretamente.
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
