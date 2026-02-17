import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Hero from "@/components/Hero";
import StructuredData from "@/components/StructuredData";
import {
  ServicesSection,
  SpecificServicesSection,
  AboutSection,
  StatsSection,
} from "@/components/sections";
import MostVisitedServicesSectionClient from "@/components/sections/MostVisitedServicesSectionClient";
import RecommendedServicesSectionClient from "@/components/sections/RecommendedServicesSectionClient";
import { generalFAQs } from "@/data/faqs";

// Code splitting: Componentes abaixo da dobra com lazy loading
// Mantém SSR para SEO, mas reduz bundle inicial
const CidadesAtuacao = dynamic(
  () => import("@/components/sections/CidadesAtuacao"),
  {
    ssr: true,
  },
);

// CalculadoraVerbas - Componente interativo, pode ser lazy loaded
// Usar ssr: true para manter SEO, mas carregar apenas quando necessário
const CalculadoraVerbas = dynamic(
  () => import("@/components/CalculadoraVerbas"),
  {
    ssr: true, // Manter SSR para SEO
  },
);

const EtapasAtendimento = dynamic(
  () => import("@/components/sections/EtapasAtendimento"),
  {
    ssr: true,
  },
);

const AtendimentoDigital = dynamic(
  () => import("@/components/sections/AtendimentoDigital"),
  {
    ssr: true,
  },
);

const FAQ = dynamic(() => import("@/components/FAQ"), {
  ssr: true,
});

const CTASection = dynamic(() => import("@/components/sections/CTASection"), {
  ssr: true,
});

// Metadata para SEO e compartilhamento
export const metadata: Metadata = {
  title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
  description:
    "Advogada especializada em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes. OAB/RS 137.760",
  keywords: [
    "advogada",
    "direito do trabalho",
    "direito de família",
    "direito criminal",
    "OAB RS",
    "advogada Porto Alegre",
    "advogada Caxias do Sul",
    "consultoria jurídica",
  ],
  authors: [{ name: "Dra. Karine Paulino" }],
  creator: "Dra. Karine Paulino",
  openGraph: {
    title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
    description:
      "Advogada especializada em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes.",
    type: "website",
    locale: "pt_BR",
    siteName: "Dra. Karine Paulino",
    url: "https://karinepaulino.com.br",
    images: [
      {
        url: "https://karinepaulino.com.br/images/logokarinepaulino.svg",
        width: 500,
        height: 500,
        alt: "Dra. Karine Paulino - Advogada OAB/RS 137.760",
        type: "image/svg+xml",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
    description:
      "Advogada Atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760",
    images: ["https://karinepaulino.com.br/images/logokarinepaulino.svg"],
    creator: "@karinepaulino",
    site: "@karinepaulino",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

// Configuração de revalidação (ISR - Incremental Static Regeneration)
export const revalidate = 3600; // 1 hora

export default function Home() {
  return (
    <>
      {/* Structured Data - Scripts JSON-LD não afetam landmarks */}
      <StructuredData type="organization" data={{}} />
      <StructuredData type="person" data={{}} />
      <StructuredData type="faq" data={{ faqs: generalFAQs }} />

      {/* Hero Section - Agora dinâmico com localização */}
      <Hero />

      {/* Services Section */}
      <ServicesSection />

      {/* Most Visited Services - Baseado em comportamento */}
      <MostVisitedServicesSectionClient />

      {/* About Section */}
      <AboutSection />

      {/* Stats Section */}
      <StatsSection />

      {/* Specific Services Section */}
      <SpecificServicesSection />

      {/* Recommended Services - Baseado em comportamento */}
      <RecommendedServicesSectionClient />

      {/* Cidades de Atuação */}
      <CidadesAtuacao />

      {/* Calculadora de Verbas */}
      <CalculadoraVerbas />

      {/* Etapas de Atendimento */}
      <EtapasAtendimento />

      {/* Atendimento Digital */}
      <AtendimentoDigital />

      {/* FAQ Section */}
      <FAQ faqs={generalFAQs} />

      {/* CTA Section */}
      <CTASection />
    </>
  );
}
