/**
 * Template: código de recuperação de senha (Feature-026.1). Recebe só os dados
 * já resolvidos; o código nunca é logado.
 */
import { BaseLayout } from "./base-layout";

export interface PasswordResetCodeEmailProps {
  recipientName: string;
  code: string;
  validMinutes: number;
}

export function PasswordResetCodeEmail({
  recipientName,
  code,
  validMinutes,
}: PasswordResetCodeEmailProps) {
  return (
    <BaseLayout previewText="Seu código para redefinir a senha do Legispro">
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        Use o código abaixo para redefinir a senha do Legispro. Ele vale por{" "}
        {validMinutes} minutos e só pode ser usado uma vez.
      </p>
      <p
        style={{
          margin: "0 0 16px",
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: 6,
        }}
      >
        {code}
      </p>
      <p style={{ margin: 0, color: "#6b7280", fontSize: 13 }}>
        Se você não pediu a redefinição, ignore esta mensagem — sua senha
        continua a mesma.
      </p>
    </BaseLayout>
  );
}
