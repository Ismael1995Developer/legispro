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

import { env } from "@/config/env";

// Metadata para SEO e compartilhamento - Foco em Direito Trabalhista para aumentar CTR
export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = env.SITE_URL;
  const title =
    "Advogada Trabalhista em Caxias do Sul | Direitos do Trabalhador";
  const description =
    "Foi demitido, não recebeu verbas rescisórias ou sofreu assédio? Atendimento em Caxias do Sul. Fale com a advogada agora no WhatsApp.";

  return {
    title,
    description,
    keywords: [
      "advogada trabalhista Caxias do Sul",
      "direitos do trabalhador",
      "verbas rescisórias",
      "assédio moral trabalho",
      "demissão sem justa causa",
      "advogada Caxias do Sul",
      "advogada trabalhista",
      "direito trabalhista",
      "consulta trabalhista",
      "defesa trabalhista",
    ],
    authors: [{ name: "Dra. Karine Paulino" }],
    creator: "Dra. Karine Paulino",
    alternates: {
      canonical: `${siteUrl}/`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "pt_BR",
      siteName: "Dra. Karine Paulino - Advogada",
      url: siteUrl,
      images: [
        {
          url: `${siteUrl}/images/social-share-1200x630.webp`,
          width: 1200,
          height: 630,
          alt: "Dra. Karine Paulino - Advogada Trabalhista Caxias do Sul",
          type: "image/webp",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description:
        "Advogada Trabalhista em Caxias do Sul. Defendendo os direitos do trabalhador.",
      images: [`${siteUrl}/images/social-share-1200x630.webp`],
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
}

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
