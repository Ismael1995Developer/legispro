/**
 * Template: lembrete genérico (compromisso, prazo, tarefa) do LegisPro
 * (OSS-A4). Sem dados sensíveis de processo no corpo — só título/data,
 * decisão do chamador sobre o que é seguro incluir.
 */
import { BaseLayout } from "./base-layout";

export interface ReminderEmailProps {
  recipientName: string;
  title: string;
  whenLabel: string;
  detailUrl: string;
}

export function ReminderEmail({
  recipientName,
  title,
  whenLabel,
  detailUrl,
}: ReminderEmailProps) {
  return (
    <BaseLayout previewText={`Lembrete: ${title} — ${whenLabel}`}>
      <p style={{ margin: "0 0 16px" }}>Olá, {recipientName}!</p>
      <p style={{ margin: "0 0 8px" }}>Você tem um lembrete no LegisPro:</p>
      <table
        role="presentation"
        width="100%"
        cellPadding={0}
        cellSpacing={0}
        style={{
          margin: "8px 0 20px",
          border: "1px solid #e5e7eb",
          borderRadius: 6,
        }}
      >
        <tbody>
          <tr>
            <td style={{ padding: "12px 16px" }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
              <div style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
                {whenLabel}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <a
        href={detailUrl}
        style={{ color: "#1e3a8a", fontSize: 14, fontWeight: 600 }}
      >
        Ver detalhes →
      </a>
    </BaseLayout>
  );
}
