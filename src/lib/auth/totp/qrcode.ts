/**
 * QR code do enrollment TOTP (OSS-A7), envolvendo qrcode@1.5.4.
 * `toDataURL` gera um PNG base64 inline — nunca sobe a imagem a lugar
 * nenhum, nunca grava em disco. O chamador decide onde exibir.
 *
 * A URI otpauth:// contém o segredo em texto claro (é assim que o app
 * autenticador o lê) — por isso isto só deve ser chamado sob sessão
 * autenticada do próprio usuário (ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 10).
 */
import QRCode from "qrcode";

export async function generateTotpQrCodeDataUrl(
  otpauthUri: string,
): Promise<string> {
  return QRCode.toDataURL(otpauthUri, { errorCorrectionLevel: "M" });
}
