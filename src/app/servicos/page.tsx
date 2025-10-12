import { Metadata } from "next";
import { generateSEOMetadata } from "@/components/SEO";
import {
  HeroSection,
  ServicesGridSection,
  WhyChooseUsSection,
  CTASection,
} from "./sections";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Serviços Jurídicos - Direito do Trabalho, Família e Criminal | Dra. Karine Paulino",
  description:
    "Conheça nossos serviços jurídicos especializados: Direito do Trabalho, Família, Criminal, Cível e Previdenciário. Atendimento personalizado.",
  keywords: [
    "serviços jurídicos",
    "direito trabalhista",
    "direito família",
    "direito criminal",
    "consulta jurídica",
    "advogado trabalhista",
    "advogado família",
    "advogado criminal",
  ],
  canonical: "/servicos",
});

export default function ServicosPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <HeroSection />
      <ServicesGridSection />
      <WhyChooseUsSection />
      <CTASection />
    </div>
  );
}
