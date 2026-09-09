/**
 * Template: convite de usuário para um tenant do LegisPro (OSS-A4).
 * Recebe só os dados já resolvidos pelo chamador (nunca busca nada no
 * banco aqui) — separação template/dados exigida pela fase.
 */
import { BaseLayout } from "./base-layout";

export interface UserInviteEmailProps {
  recipientName: string;
  tenantName: string;
  inviteUrl: string;
  invitedByName: string;
}

export function UserInviteEmail({
  recipientName,
  tenantName,
  inviteUrl,
  invitedByName,
}: UserInviteEmailProps) {
  return (
    <BaseLayout
      previewText={`${invitedByName} convidou você para o ${tenantName} no LegisPro`}
    >
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        <strong>{invitedByName}</strong> convidou você para acessar o{" "}
        <strong>{tenantName}</strong> no LegisPro.
      </p>
      <table role="presentation" cellPadding={0} cellSpacing={0}>
        <tbody>
          <tr>
            <td
              style={{
                borderRadius: 6,
                backgroundColor: "#1e3a8a",
              }}
            >
              <a
                href={inviteUrl}
                style={{
                  display: "inline-block",
                  padding: "12px 24px",
                  color: "#ffffff",
                  fontSize: 15,
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Aceitar convite
              </a>
            </td>
          </tr>
        </tbody>
      </table>
      <p style={{ margin: "24px 0 0", fontSize: 13, color: "#6b7280" }}>
        Se você não esperava este convite, pode ignorar este e-mail com
        segurança.
      </p>
    </BaseLayout>
  );
}
