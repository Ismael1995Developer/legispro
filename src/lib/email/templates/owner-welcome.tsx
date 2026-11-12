/**
 * Template: boas-vindas ao titular de um escritório novo do Legispro (criado
 * pela ponte com o LeadForge). Leva uma senha temporária — a primeira entrada
 * obriga a troca (`mustChangePassword`). Recebe os dados já resolvidos.
 */
import { BaseLayout } from "./base-layout";

export interface OwnerWelcomeEmailProps {
  recipientName: string;
  tenantName: string;
  loginUrl: string;
  email: string;
  tempPassword: string;
}

export function OwnerWelcomeEmail({
  recipientName,
  tenantName,
  loginUrl,
  email,
  tempPassword,
}: OwnerWelcomeEmailProps) {
  return (
    <BaseLayout
      previewText={`Seu escritório ${tenantName} no Legispro está pronto`}
    >
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        O escritório <strong>{tenantName}</strong> já está disponível no
        Legispro. Entre com os dados abaixo — o sistema pedirá que você troque a
        senha no primeiro acesso.
      </p>
      <p style={{ margin: "0 0 8px" }}>
        <strong>Endereço:</strong> <a href={loginUrl}>{loginUrl}</a>
      </p>
      <p style={{ margin: "0 0 8px" }}>
        <strong>E-mail:</strong> {email}
      </p>
      <p style={{ margin: "0 0 16px" }}>
        <strong>Senha temporária:</strong> {tempPassword}
      </p>
      <p style={{ margin: 0, color: "#6b7280", fontSize: 13 }}>
        Se você não solicitou este acesso, ignore esta mensagem.
      </p>
    </BaseLayout>
  );
}
