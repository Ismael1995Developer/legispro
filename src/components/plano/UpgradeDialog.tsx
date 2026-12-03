"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatBRL } from "@/lib/landing/offer";

export interface UpgradeDialogItem {
  label: string;
  summary?: string | null;
  priceCents: number;
  /** monthly = assinatura recorrente; once = pagamento único. */
  cycle: "monthly" | "once";
  href: string | null;
  kind: "plano" | "extra" | "serviço";
}

/**
 * Confirmação antes de abrir o checkout da LeadForge. Diz o que será
 * contratado, o preço e a periodicidade (que vêm da LeadForge) e que NADA é
 * liberado antes da confirmação do pagamento. Abrir o checkout não contrata.
 */
export default function UpgradeDialog({
  item,
  onClose,
}: {
  item: UpgradeDialogItem | null;
  onClose: () => void;
}) {
  const periodicidade =
    item?.cycle === "monthly"
      ? "por mês, renovação automática"
      : "pagamento único";
  return (
    <ConfirmDialog
      isOpen={Boolean(item)}
      onClose={onClose}
      onConfirm={() => {
        if (item?.href) {
          window.open(item.href, "_blank", "noopener,noreferrer");
        }
        onClose();
      }}
      title={item ? `Contratar ${item.label}` : ""}
      message="Você será levado ao checkout seguro da LeadForge para concluir a contratação."
      confirmText="Ir para o checkout"
      cancelText="Agora não"
      variant="info"
      confirmDisabled={!item?.href}
    >
      {item ? (
        <dl className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-800">
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Item</dt>
            <dd className="text-right font-medium">
              {item.label}
              {item.summary ? (
                <span className="block text-xs font-normal text-gray-600">
                  {item.summary}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Valor</dt>
            <dd className="text-right font-medium">
              {formatBRL(item.priceCents)}
              <span className="block text-xs font-normal text-gray-600">
                {periodicidade}
              </span>
            </dd>
          </div>
          <p className="border-t border-gray-200 pt-2 text-xs text-gray-700">
            O {item.kind} só passa a valer no escritório depois que a LeadForge
            confirmar o pagamento. Abrir o checkout não gera cobrança.
          </p>
        </dl>
      ) : null}
    </ConfirmDialog>
  );
}
