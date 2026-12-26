import { FeaturePage, featureMetadata } from "@/components/landing/FeaturePage";
import { SOLO_PAGE } from "@/components/landing/feature-pages";

// Literal: o Next não aceita constante importada aqui. Mesmo prazo da home.
export const revalidate = 300;

export const metadata = featureMetadata(SOLO_PAGE);

export default function Page() {
  return <FeaturePage page={SOLO_PAGE} />;
}
