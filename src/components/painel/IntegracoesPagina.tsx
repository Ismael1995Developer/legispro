import { INTEGRATION_ITEMS } from "@/lib/config/settings-items";
import { SettingsItemCard } from "@/components/painel/ConfiguracoesGrade";
import VoltarConfiguracoes from "@/components/painel/VoltarConfiguracoes";

/** Google Agenda, WhatsApp e Meta Ads, fora da grade principal. */
export default function IntegracoesPagina() {
  return (
    <div className="space-y-6">
      <header>
        <VoltarConfiguracoes />
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Integrações</h1>
        <p className="mt-1 text-sm text-gray-600">
          Conecte a agenda e os canais do escritório.
        </p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {INTEGRATION_ITEMS.map((item) => (
          <li key={item.slug}>
            <SettingsItemCard item={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}
