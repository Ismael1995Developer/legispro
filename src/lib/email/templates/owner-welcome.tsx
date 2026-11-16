/**
 * Template: boas-vindas ao titular de um escritório novo do LegisPro (criado
 * pela ponte com o LeadForge). Não leva senha: leva o botão "Definir minha
 * senha", com um link de uso único (`issueSetPasswordLink`). Senha escrita no
 * e-mail é insegura e um dos sinais mais fortes de spam. Recebe os dados já
 * resolvidos.
 */
import { BaseLayout } from "./base-layout";

export interface OwnerWelcomeEmailProps {
  recipientName: string;
  tenantName: string;
  email: string;
  /** Link de uso único para definir a senha (token no fragmento `#t=`). */
  setPasswordUrl: string;
  /** Página "Esqueci minha senha", para quando o link vencer. */
  recoverUrl: string;
  /** Validade do link, em horas. */
  linkValidHours: number;
}

export function OwnerWelcomeEmail({
  recipientName,
  tenantName,
  email,
  setPasswordUrl,
  recoverUrl,
  linkValidHours,
}: OwnerWelcomeEmailProps) {
  return (
    <BaseLayout
      previewText={`Seu escritório ${tenantName} no LegisPro está pronto`}
    >
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        O escritório <strong>{tenantName}</strong> já está disponível no
        LegisPro. Para entrar, defina a sua senha pelo botão abaixo. Seu login é
        o e-mail <strong>{email}</strong>.
      </p>
      <table role="presentation" cellPadding={0} cellSpacing={0}>
        <tbody>
          <tr>
            <td style={{ borderRadius: 6, backgroundColor: "#1e3a8a" }}>
              <a
                href={setPasswordUrl}
                style={{
                  display: "inline-block",
                  padding: "12px 24px",
                  color: "#ffffff",
                  fontSize: 15,
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Definir minha senha
              </a>
            </td>
          </tr>
        </tbody>
      </table>
      <p style={{ margin: "24px 0 0", fontSize: 13, color: "#6b7280" }}>
        O link vale por {linkValidHours} horas e funciona uma única vez. Se ele
        vencer, use <a href={recoverUrl}>Esqueci minha senha</a> com este
        e-mail.
      </p>
      <p style={{ margin: "12px 0 0", fontSize: 13, color: "#6b7280" }}>
        Se você não solicitou este acesso, ignore esta mensagem.
      </p>
    </BaseLayout>
  );
}
