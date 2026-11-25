/** Formas que todo escritório novo já traz. Lista vazia é que recebe o kit. */

export interface PaymentDefault {
  value: string;
  label: string;
}

export const DEFAULT_PAYMENT_METHODS: readonly PaymentDefault[] = [
  { value: "pix", label: "PIX" },
  { value: "transferencia", label: "Transferência" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "boleto", label: "Boleto" },
  { value: "cartao", label: "Cartão" },
  { value: "cheque", label: "Cheque" },
];

export function paymentDefaultsToSeed(existingCount: number): PaymentDefault[] {
  if (existingCount > 0) return [];
  return [...DEFAULT_PAYMENT_METHODS];
}
