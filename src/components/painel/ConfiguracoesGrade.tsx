import Link from "next/link";
import { CreditCard, Gift, LifeBuoy, Rocket, Store } from "lucide-react";
import {
  INTEGRATION_ITEMS,
  SETTINGS_ITEMS,
  SETTINGS_TONES,
  type SettingsItem,
} from "@/lib/config/settings-items";

const CARD =
  "flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 bg-neutral-white px-4 py-6 text-center text-sm text-gray-900 transition-colors";
const CARD_ATIVO =
  "hover:border-primary hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Circulo({
  item,
  pequeno = false,
  title,
}: {
  item: Pick<SettingsItem, "icone" | "tom">;
  pequeno?: boolean;
  title?: string;
}) {
  const Icone = item.icone;
  return (
    <span
      aria-hidden="true"
      title={title}
      className={`flex items-center justify-center rounded-full ${SETTINGS_TONES[item.tom]} ${pequeno ? "h-7 w-7" : "h-11 w-11"}`}
    >
      <Icone className={pequeno ? "h-3.5 w-3.5" : "h-5 w-5"} />
    </span>
  );
}

export function SettingsItemCard({ item }: { item: SettingsItem }) {
  const dentro =
    item.slug === "integracoes" ? (
      <span className="flex items-center gap-2">
        {INTEGRATION_ITEMS.map((filho) => (
          <Circulo key={filho.slug} item={filho} pequeno title={filho.titulo} />
        ))}
      </span>
    ) : null;
  const corpo = (
    <>
      <Circulo item={item} />
      <span>{item.titulo}</span>
      {dentro}
      {item.kind === "breve" ? (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
          Em breve
        </span>
      ) : null}
    </>
  );
  if (item.kind === "breve") {
    return (
      <div
        aria-disabled="true"
        className={`${CARD} cursor-not-allowed opacity-70`}
      >
        {corpo}
      </div>
    );
  }
  return (
    <Link
      href={`/painel/configuracoes/${item.slug}`}
      className={`${CARD} ${CARD_ATIVO}`}
    >
      {corpo}
    </Link>
  );
}

/**
 * Grade de cartões de Configurações: ícone num círculo suave e o nome embaixo.
 * Cada cartão leva à página do assunto; "Em breve" fica desabilitado.
 */
export default function ConfiguracoesGrade({
  planoAtivo = false,
}: {
  planoAtivo?: boolean;
}) {
  return (
    <div className="space-y-6">
      <header className="rounded-xl bg-neutral-white px-5 py-4 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
        <p className="mt-1 text-sm text-gray-600">
          Integrações e ajustes do sistema.
        </p>
      </header>

      <nav aria-label="Configurações">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {planoAtivo ? (
            <>
              <li>
                <Link
                  href="/painel/configuracoes/plano-e-cobranca"
                  className={`${CARD} ${CARD_ATIVO}`}
                >
                  <Circulo item={{ icone: CreditCard, tom: "amber" }} />
                  <span>Plano e cobrança</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/painel/configuracoes/upgrade-extras"
                  className={`${CARD} ${CARD_ATIVO}`}
                >
                  <Circulo item={{ icone: Rocket, tom: "emerald" }} />
                  <span>Upgrade e serviços extras</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/painel/configuracoes/marketplace"
                  className={`${CARD} ${CARD_ATIVO}`}
                >
                  <Circulo item={{ icone: Store, tom: "indigo" }} />
                  <span>LeadForge Marketplace</span>
                </Link>
              </li>
              {/* Feature-044: suporte e indicações, também pela ponte. */}
              <li>
                <Link
                  href="/painel/configuracoes/suporte"
                  className={`${CARD} ${CARD_ATIVO}`}
                >
                  <Circulo item={{ icone: LifeBuoy, tom: "sky" }} />
                  <span>Suporte e sugestões</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/painel/configuracoes/indicacoes"
                  className={`${CARD} ${CARD_ATIVO}`}
                >
                  <Circulo item={{ icone: Gift, tom: "rose" }} />
                  <span>Programa de indicações</span>
                </Link>
              </li>
            </>
          ) : null}
          {SETTINGS_ITEMS.map((item) => (
            <li key={item.slug}>
              <SettingsItemCard item={item} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
