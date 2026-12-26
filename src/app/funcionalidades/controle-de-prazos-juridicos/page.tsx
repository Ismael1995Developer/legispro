import { FeaturePage, featureMetadata } from "@/components/landing/FeaturePage";
import { DEADLINES_PAGE } from "@/components/landing/feature-pages";

// Literal: o Next não aceita constante importada aqui. Mesmo prazo da home.
export const revalidate = 300;

export const metadata = featureMetadata(DEADLINES_PAGE);

export default function Page() {
  return <FeaturePage page={DEADLINES_PAGE} />;
}
