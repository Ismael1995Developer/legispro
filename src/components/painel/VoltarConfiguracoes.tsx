import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Seta "← Configurações" no topo de cada assunto da área de Configurações. */
export default function VoltarConfiguracoes() {
  return (
    <Link
      href="/painel/configuracoes"
      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      Configurações
    </Link>
  );
}
