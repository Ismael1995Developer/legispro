import Link from "next/link";
import { trialEndNotice } from "@/lib/platform/trial-end";

/**
 * Feature-074 (LeadForge): aviso do fim do teste grátis para o titular. A
 * data vem da LeadForge pela ponte; aqui só se mostra. Sem dado pessoal.
 */
export default function TrialEndNotice({
  endsAt,
  now,
}: {
  endsAt: Date | null;
  now: Date;
}) {
  const notice = trialEndNotice(endsAt, now);
  if (!notice) return null;
  return (
    <div
      role="status"
      className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
        notice.tone === "active"
          ? "border-sky-200 bg-sky-50 text-sky-900"
          : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
    >
      <span>{notice.text}</span>
      <Link
        href="/painel/configuracoes/plano-e-cobranca"
        className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Ver planos
      </Link>
    </div>
  );
}
