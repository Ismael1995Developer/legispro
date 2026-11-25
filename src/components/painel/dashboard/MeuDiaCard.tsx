import Link from "next/link";
import type { MeuDiaItem } from "@/lib/dashboard/meu-dia";

const TONE_LABEL = {
  urgente: "Urgente",
  alta: "Prioridade alta",
  normal: "Administrativo",
} as const;

export default function MeuDiaCard({ items }: { items: MeuDiaItem[] }) {
  return (
    <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">Meu dia</h2>
      <p className="mt-1 text-xs text-gray-500">
        O que pede ação agora, do mais urgente ao resto.
      </p>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">Nada urgente para hoje.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex min-h-11 items-center justify-between gap-3 py-2 hover:bg-gray-50"
              >
                <span>
                  <span className="block text-sm font-medium text-gray-900">
                    {item.label}
                  </span>
                  <span className="block text-xs text-gray-500">
                    {item.detail}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                  {TONE_LABEL[item.tone]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
