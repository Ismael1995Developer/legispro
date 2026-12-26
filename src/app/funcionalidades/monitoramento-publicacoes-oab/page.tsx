import { FeaturePage, featureMetadata } from "@/components/landing/FeaturePage";
import { OAB_PAGE } from "@/components/landing/feature-pages";

// Literal: o Next não aceita constante importada aqui. Mesmo prazo da home.
export const revalidate = 300;

export const metadata = featureMetadata(OAB_PAGE);

export default function Page() {
  return <FeaturePage page={OAB_PAGE} />;
}
