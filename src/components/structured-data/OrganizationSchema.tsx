import { env } from "@/config/env";

export default function OrganizationSchema() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "LegalService",
    "@id": `${env.SITE_URL}/#organization`,
    name: "Dra. Karine Paulino - Advogada",
    alternateName: "Karine Paulino Advocacia",
    url: env.SITE_URL,
    logo: `${env.SITE_URL}/images/logo-tranparente-e-circular.webp`,
    image: `${env.SITE_URL}/images/logo-tranparente-e-circular.webp`,
    description:
      "Escritório de advocacia especializado em Direito do Trabalho, Família e Criminal em Caxias do Sul-RS. OAB/RS 137.760. Atendimento presencial e online.",
    email: "advkarinecorreia@gmail.com",
    telephone: "+55-54-99214-3922",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Caxias do Sul",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: -29.1634,
      longitude: -51.1797,
    },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: "+55-54-99214-3922",
      contactType: "customer service",
      areaServed: "BR",
      availableLanguage: "pt-BR",
    },
    areaServed: [
      {
        "@type": "City",
        name: "Caxias do Sul",
        containedInPlace: {
          "@type": "State",
          name: "Rio Grande do Sul",
        },
      },
      {
        "@type": "City",
        name: "Bento Gonçalves",
        containedInPlace: {
          "@type": "State",
          name: "Rio Grande do Sul",
        },
      },
      {
        "@type": "City",
        name: "Farroupilha",
        containedInPlace: {
          "@type": "State",
          name: "Rio Grande do Sul",
        },
      },
    ],
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "09:00",
        closes: "18:00",
      },
    ],
    sameAs: [
      "https://www.instagram.com/advkarinepaulino/",
      "https://www.linkedin.com/in/karine-alves-paulino-6062121b6/",
    ],
    memberOf: {
      "@type": "Organization",
      name: "Ordem dos Advogados do Brasil - Seccional Rio Grande do Sul",
      alternateName: "OAB/RS",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
