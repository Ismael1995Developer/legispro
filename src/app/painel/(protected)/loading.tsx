import { SkeletonPage } from "@/components/ui/Loading";

/** Feature-031.6: indicação de carregamento na navegação do painel (as telas
 * são renderizadas no servidor e, sem isto, a tela ficava parada até a
 * resposta chegar). Feature-046.1: o formato de uma lista no lugar do
 * "Carregando..." (vale para as rotas sem `loading.tsx` próprio). */
export default function PainelLoading() {
  return <SkeletonPage variant="list" />;
}
