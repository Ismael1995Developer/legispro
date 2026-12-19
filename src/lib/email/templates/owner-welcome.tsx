/**
 * Template: boas-vindas ao titular de um escritório novo do LegisPro (criado
 * pela ponte com o LeadForge). Não leva senha: leva o botão "Definir minha
 * senha", com um link de uso único (`issueSetPasswordLink`). Senha escrita no
 * e-mail é insegura e um dos sinais mais fortes de spam. Recebe os dados já
 * resolvidos.
 *
 * Feature-037 (LeadForge): visual com a marca, três primeiros passos e, quando
 * a LeadForge manda, o plano contratado e a oferta do plano acima.
 */
import { BaseLayout, EMAIL_COLORS } from "./base-layout";
import { EmailButton, UpgradeBlock, type UpgradeOffer } from "./parts";

export interface OwnerWelcomeEmailProps {
  recipientName: string;
  tenantName: string;
  email: string;
  /** Link de uso único para definir a senha (token no fragmento `#t=`). */
  setPasswordUrl: string | null;
  loginUrl?: string;
  /** Página "Esqueci minha senha", para quando o link vencer. */
  recoverUrl: string;
  /** Validade do link, em horas. */
  linkValidHours: number;
  /** Plano contratado (nome exibido), quando a LeadForge informa. */
  planLabel?: string | null;
  /** Oferta do plano acima, calculada pela LeadForge. */
  upgrade?: UpgradeOffer | null;
}

const STEPS = [
  "Defina sua senha pelo botão abaixo.",
  "Cadastre seus clientes e processos — ou importe a planilha que você já usa.",
  "Convide sua equipe em Usuários e acompanhe prazos e audiências na Agenda.",
];

export function OwnerWelcomeEmail({
  recipientName,
  tenantName,
  email,
  setPasswordUrl,
  loginUrl,
  recoverUrl,
  linkValidHours,
  planLabel,
  upgrade,
}: OwnerWelcomeEmailProps) {
  return (
    <BaseLayout
      previewText={`Seu escritório ${tenantName} no LegisPro está pronto`}
      title="Seu escritório está pronto"
    >
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        O escritório <strong>{tenantName}</strong> já está disponível no
        LegisPro
        {planLabel ? (
          <>
            {" "}
            no plano <strong>{planLabel}</strong>
          </>
        ) : null}
        . Seu login é o e-mail <strong>{email}</strong>.
      </p>

      <table
        role="presentation"
        width="100%"
        cellPadding={0}
        cellSpacing={0}
        style={{
          width: "100%",
          margin: "4px 0 8px",
          borderCollapse: "separate",
          border: `1px solid ${EMAIL_COLORS.border}`,
          borderRadius: 12,
          backgroundColor: EMAIL_COLORS.bg,
        }}
      >
        <tbody>
          {STEPS.map((step, index) => (
            <tr key={step}>
              <td
                valign="top"
                style={{
                  padding: "12px 0 12px 16px",
                  width: 28,
                  borderTop:
                    index > 0 ? `1px solid ${EMAIL_COLORS.border}` : "none",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: 24,
                    height: 24,
                    lineHeight: "24px",
                    borderRadius: 12,
                    textAlign: "center",
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#ffffff",
                    backgroundColor: EMAIL_COLORS.brand,
                  }}
                >
                  {index + 1}
                </span>
              </td>
              <td
                style={{
                  padding: "12px 16px 12px 10px",
                  fontSize: 14,
                  lineHeight: "22px",
                  color: EMAIL_COLORS.text,
                  borderTop:
                    index > 0 ? `1px solid ${EMAIL_COLORS.border}` : "none",
                }}
              >
                {index === 0 && !setPasswordUrl
                  ? "Entre pela LeadForge com sua conta Google."
                  : step}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {setPasswordUrl ? (
        <EmailButton href={setPasswordUrl} label="Definir minha senha" />
      ) : loginUrl ? (
        <EmailButton href={loginUrl} label="Abrir LegisPro" />
      ) : null}

      {setPasswordUrl && (
        <p
          style={{
            margin: "16px 0 0",
            fontSize: 13,
            lineHeight: "20px",
            color: EMAIL_COLORS.muted,
          }}
        >
          O link vale por {linkValidHours} horas e funciona uma única vez. Se
          ele vencer, use{" "}
          <a href={recoverUrl} style={{ color: EMAIL_COLORS.brand }}>
            Esqueci minha senha
          </a>{" "}
          com este e-mail.
        </p>
      )}
      <p
        style={{
          margin: "8px 0 0",
          fontSize: 13,
          lineHeight: "20px",
          color: EMAIL_COLORS.muted,
        }}
      >
        Se você não solicitou este acesso, ignore esta mensagem.
      </p>

      {upgrade ? <UpgradeBlock offer={upgrade} /> : null}
    </BaseLayout>
  );
}
