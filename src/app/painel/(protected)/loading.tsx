import { LoadingCard } from "@/components/ui/Loading";

/** Feature-031.6: indicação de carregamento na navegação do painel (as telas
 * são renderizadas no servidor e, sem isto, a tela ficava parada até a
 * resposta chegar). */
export default function PainelLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <LoadingCard text="Carregando..." />
    </div>
  );
}
