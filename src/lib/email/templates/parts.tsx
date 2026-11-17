/**
 * Peças dos e-mails do LegisPro (Feature-037 da LeadForge): botão principal com
 * o endereço por extenso e bloco de oferta de upgrade. Tabela + estilo inline,
 * como o `BaseLayout`.
 */
import { EMAIL_COLORS } from "./base-layout";

export function EmailButton({ href, label }: { href: string; label: string }) {
  return (
    <>
      <table
        role="presentation"
        cellPadding={0}
        cellSpacing={0}
        style={{ margin: "24px 0 10px" }}
      >
        <tbody>
          <tr>
            <td
              style={{ borderRadius: 10, backgroundColor: EMAIL_COLORS.brand }}
            >
              <a
                href={href}
                style={{
                  display: "inline-block",
                  padding: "14px 28px",
                  color: "#ffffff",
                  fontSize: 15,
                  fontWeight: 700,
                  textDecoration: "none",
                  borderRadius: 10,
                }}
              >
                {label}
              </a>
            </td>
          </tr>
        </tbody>
      </table>
      <p
        style={{
          margin: "0 0 8px",
          fontSize: 12,
          lineHeight: "18px",
          color: EMAIL_COLORS.muted,
        }}
      >
        Se o botão não abrir, copie este endereço no navegador:
        <br />
        <a
          href={href}
          style={{ color: EMAIL_COLORS.brand, wordBreak: "break-all" }}
        >
          {href}
        </a>
      </p>
    </>
  );
}

export interface UpgradeOffer {
  title: string;
  priceLabel: string;
  highlights: string[];
  url: string;
  cta: string;
}

/** Oferta do plano acima, calculada pela LeadForge (preço publicado). */
export function UpgradeBlock({ offer }: { offer: UpgradeOffer }) {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      style={{
        width: "100%",
        margin: "28px 0 0",
        borderCollapse: "separate",
        border: `1px solid ${EMAIL_COLORS.gold}`,
        borderRadius: 14,
        backgroundColor: EMAIL_COLORS.goldSoft,
      }}
    >
      <tbody>
        <tr>
          <td style={{ padding: "22px 24px" }}>
            <p
              style={{
                margin: "0 0 6px",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: EMAIL_COLORS.goldText,
              }}
            >
              Próximo passo para o seu escritório
            </p>
            <p
              style={{
                margin: "0 0 6px",
                fontSize: 18,
                fontWeight: 700,
                lineHeight: "24px",
                color: EMAIL_COLORS.brand,
              }}
            >
              {offer.title}
            </p>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                lineHeight: "22px",
                color: "#374151",
              }}
            >
              {offer.priceLabel}
            </p>
            {offer.highlights.length > 0 ? (
              <table
                role="presentation"
                cellPadding={0}
                cellSpacing={0}
                style={{ margin: "12px 0 0" }}
              >
                <tbody>
                  {offer.highlights.map((item) => (
                    <tr key={item}>
                      <td
                        valign="top"
                        style={{
                          padding: "3px 8px 3px 0",
                          fontSize: 14,
                          color: EMAIL_COLORS.goldText,
                        }}
                      >
                        ✓
                      </td>
                      <td
                        style={{
                          padding: "3px 0",
                          fontSize: 14,
                          lineHeight: "21px",
                          color: EMAIL_COLORS.text,
                        }}
                      >
                        {item}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <table
              role="presentation"
              cellPadding={0}
              cellSpacing={0}
              style={{ margin: "18px 0 0" }}
            >
              <tbody>
                <tr>
                  <td
                    style={{
                      borderRadius: 10,
                      border: `2px solid ${EMAIL_COLORS.brand}`,
                    }}
                  >
                    <a
                      href={offer.url}
                      style={{
                        display: "inline-block",
                        padding: "10px 22px",
                        fontSize: 14,
                        fontWeight: 700,
                        color: EMAIL_COLORS.brand,
                        textDecoration: "none",
                      }}
                    >
                      {offer.cta}
                    </a>
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  );
}
