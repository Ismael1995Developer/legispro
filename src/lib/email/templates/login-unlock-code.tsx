/**
 * Código para liberar o login depois de 3 senhas erradas.
 * Não troca a senha — só destrava a conta.
 */
import { BaseLayout } from "./base-layout";

export interface LoginUnlockCodeEmailProps {
  recipientName: string;
  code: string;
  validMinutes: number;
}

export function LoginUnlockCodeEmail({
  recipientName,
  code,
  validMinutes,
}: LoginUnlockCodeEmailProps) {
  return (
    <BaseLayout previewText="Código para liberar o login do LegisPro">
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 16px" }}>
        O login foi bloqueado depois de 3 tentativas com senha incorreta. Digite
        este código na tela de entrar, junto com a sua senha. Ele vale por{" "}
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
        Se não foi você, ignore esta mensagem e troque a senha em “Esqueci minha
        senha”.
      </p>
    </BaseLayout>
  );
}
