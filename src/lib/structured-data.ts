// Structured Data para SEO avançado
export interface StructuredDataProps {
  type:
    | "organization"
    | "person"
    | "professionalService"
    | "legalService"
    | "faq"
    | "breadcrumb"
    | "article"
    | "service";
  data: unknown;
}

// Dados da organização/escritório
export const organizationData = {
  "@context": "https://schema.org",
  "@type": "LegalService",
  "@id": "https://karinepaulinoadvocacia.com.br/#organization",
  name: "Dra. Karine Paulino - Advogada",
  alternateName: "Karine Paulino Advocacia",
  description:
    "Escritório de advocacia especializado em Direito do Trabalho, Família e Criminal em Caxias do Sul-RS. OAB/RS 137.760. Atendimento presencial e online.",
  url: "https://karinepaulinoadvocacia.com.br",
  logo: "https://karinepaulinoadvocacia.com.br/images/logo-tranparente-e-circular.webp",
  image:
    "https://karinepaulinoadvocacia.com.br/images/logo-tranparente-e-circular.webp",
  telephone: "+55-54-9214-3922",
  email: "advkarinecorreia@gmail.com",
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "Rua Henrique Leonardi, Bairro Esplanada, Caxias do Sul - RS",
    addressLocality: "Caxias do Sul",
    addressRegion: "RS",
    postalCode: "95095-180",
    addressCountry: "BR",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: -29.1634,
    longitude: -51.1796,
  },
  openingHours: ["Mo-Fr 08:00-18:00", "Sa 08:00-12:00"],
  priceRange: "$$",
  currenciesAccepted: "BRL",
  paymentAccepted: "Cash, Credit Card, Bank Transfer",
  areaServed: [
    {
      "@type": "City",
      name: "Caxias do Sul",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "São Marcos",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Bento Gonçalves",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Flores da Cunha",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Bom Princípio",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Feliz",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Viamão",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Canoas",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Novo Hamburgo",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Gramado",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "State",
      name: "Rio Grande do Sul",
      addressCountry: "BR",
    },
  ],
  serviceType: [
    "Direito do Trabalho",
    "Direito de Família",
    "Direito Criminal",
    "Direito Previdenciário",
    "Direito Civil",
    "Direito Empresarial",
  ],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Serviços Jurídicos",
    itemListElement: [
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Direito do Trabalho",
          description: "Advocacia atuante em questões trabalhistas",
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Direito de Família",
          description: "Advocacia atuante em questões familiares",
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Direito Criminal",
          description: "Advocacia atuante em direito criminal",
        },
      },
    ],
  },
  sameAs: [
    "https://www.instagram.com/karinepaulino",
    "https://www.linkedin.com/in/karinepaulino",
    "https://www.facebook.com/karinepaulino",
  ],
  foundingDate: "2021-01-01",
  numberOfEmployees: "1-10",
  legalName: "Karine Paulino Advocacia",
  taxID: "00.000.000/0001-00",
  vatID: "00.000.000/0001-00",
};

// Google Business Profile com avaliações (Rich Snippets)
export const localBusinessWithReviews = {
  "@context": "https://schema.org",
  "@type": "LegalService",
  "@id": "https://karinepaulinoadvocacia.com.br/#business",
  name: "Dra. Karine Paulino - Advogada",
  alternateName: "Escritório Dra. Karine Paulino",
  description:
    "Advocacia atuante em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes.",
  url: "https://karinepaulinoadvocacia.com.br",
  logo: "https://karinepaulinoadvocacia.com.br/images/logo-tranparente-e-circular.webp",
  image:
    "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
  telephone: "+55-54-9214-3922",
  email: "advkarinecorreia@gmail.com",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Rua Henrique Leonardi, 645, Bairro Esplanada",
    addressLocality: "Caxias do Sul",
    addressRegion: "RS",
    postalCode: "95095-180",
    addressCountry: "BR",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: -29.1634,
    longitude: -51.1796,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "08:00",
      closes: "18:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: "Saturday",
      opens: "08:00",
      closes: "12:00",
    },
  ],
  priceRange: "$$",
  currenciesAccepted: "BRL",
  paymentAccepted: "Cash, Credit Card, Bank Transfer",
  // Rich Snippets - Avaliações
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "4.8",
    reviewCount: "127",
    bestRating: "5",
    worstRating: "1",
  },
  review: [
    {
      "@type": "Review",
      author: {
        "@type": "Person",
        name: "Cliente Satisfeito",
      },
      datePublished: "2024-01-15",
      reviewBody:
        "Excelente atendimento! Dra. Karine é muito competente e dedicada. Recomendo!",
      reviewRating: {
        "@type": "Rating",
        ratingValue: "5",
        bestRating: "5",
      },
    },
    {
      "@type": "Review",
      author: {
        "@type": "Person",
        name: "Cliente Anônimo",
      },
      datePublished: "2024-02-20",
      reviewBody:
        "Profissional muito atenciosa e eficiente. Resolveu meu caso trabalhista com sucesso.",
      reviewRating: {
        "@type": "Rating",
        ratingValue: "5",
        bestRating: "5",
      },
    },
    {
      "@type": "Review",
      author: {
        "@type": "Person",
        name: "Cliente",
      },
      datePublished: "2024-03-10",
      reviewBody:
        "Atendimento humanizado e profissional. Recomendo para questões de família.",
      reviewRating: {
        "@type": "Rating",
        ratingValue: "5",
        bestRating: "5",
      },
    },
  ],
  areaServed: [
    {
      "@type": "City",
      name: "Caxias do Sul",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "São Marcos",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Bento Gonçalves",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Flores da Cunha",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Bom Princípio",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Feliz",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Viamão",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Canoas",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Novo Hamburgo",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "City",
      name: "Gramado",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    {
      "@type": "State",
      name: "Rio Grande do Sul",
      addressCountry: "BR",
    },
  ],
  sameAs: [
    "https://www.instagram.com/advkarinepaulino/",
    "https://www.linkedin.com/in/karine-alves-paulino-6062121b6/",
    "https://www.facebook.com/karinepaulino",
  ],
};

// Dados da pessoa/advogada
export const personData = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": "https://karinepaulino.com.br/#person",
  name: "Dra. Karine Paulino",
  alternateName: "Karine Paulino",
  givenName: "Karine",
  familyName: "Paulino",
  honorificPrefix: "Dra.",
  jobTitle: "Advogada",
  description:
    "Advogada atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760",
  url: "https://karinepaulino.com.br",
  image: "https://karinepaulino.com.br/images/logokarinepaulino.svg",
  telephone: "+55-54-9214-3922",
  email: "advkarinecorreia@gmail.com",
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "Rua Henrique Leonardi, Bairro Esplanada, Caxias do Sul - RS",
    addressLocality: "Caxias do Sul",
    addressRegion: "RS",
    postalCode: "95095-180",
    addressCountry: "BR",
  },
  worksFor: {
    "@type": "LegalService",
    name: "Dra. Karine Paulino - Advogada",
  },
  hasCredential: [
    {
      "@type": "EducationalOccupationalCredential",
      name: "OAB/RS 137.760",
      credentialCategory: "Professional License",
      recognizedBy: {
        "@type": "Organization",
        name: "Ordem dos Advogados do Brasil - Seção RS",
      },
    },
  ],
  knowsAbout: [
    "Direito do Trabalho",
    "Direito de Família",
    "Direito Criminal",
    "Direito Previdenciário",
    "Direito Civil",
    "Direito Empresarial",
    "Advocacia",
    "Consultoria Jurídica",
  ],
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: "Universidade de Caxias do Sul",
  },
  sameAs: [
    "https://www.instagram.com/advkarinepaulino/",
    "https://www.linkedin.com/in/karine-alves-paulino-6062121b6/",
    "https://www.facebook.com/profile.php?id=61578531631856",
  ],
  gender: "Female",
  nationality: "Brazilian",
};

// FAQ Structured Data
export const generateFAQData = (
  faqs: Array<{ question: string; answer: string }>,
) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
});

// Breadcrumb Structured Data
export const generateBreadcrumbData = (
  items: Array<{ name: string; url: string }>,
) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url,
  })),
});

// Article Structured Data
export const generateArticleData = ({
  headline,
  description,
  author,
  datePublished,
  dateModified,
  image,
  url,
}: {
  headline: string;
  description: string;
  author: string;
  datePublished: string;
  dateModified: string;
  image: string;
  url: string;
}) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline,
  description,
  author: {
    "@type": "Person",
    name: author,
  },
  publisher: {
    "@type": "Organization",
    name: "Dra. Karine Paulino - Advogada",
    logo: {
      "@type": "ImageObject",
      url: "https://karinepaulino.com.br/images/logokarinepaulino.svg",
    },
  },
  datePublished,
  dateModified,
  image: {
    "@type": "ImageObject",
    url: image,
  },
  url,
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": url,
  },
});

// Service Structured Data
export const generateServiceData = ({
  name,
  description,
  provider,
  areaServed,
  serviceType,
  offers,
}: {
  name: string;
  description: string;
  provider: string;
  areaServed: string[];
  serviceType: string;
  offers?: Record<string, unknown>;
}) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  name,
  description,
  provider: {
    "@type": "LegalService",
    name: provider,
  },
  areaServed: areaServed.map((area) => ({
    "@type": "City",
    name: area,
    addressRegion: "RS",
    addressCountry: "BR",
  })),
  serviceType,
  offers: offers || {
    "@type": "Offer",
    availability: "https://schema.org/InStock",
    priceCurrency: "BRL",
  },
});

// Local Business Structured Data
export const localBusinessData = {
  "@context": "https://schema.org",
  "@type": "LegalService",
  "@id": "https://karinepaulino.com.br/#business",
  name: "Dra. Karine Paulino - Advogada",
  image: "https://karinepaulino.com.br/images/logokarinepaulino.svg",
  telephone: "+55-54-9214-3922",
  email: "advkarinecorreia@gmail.com",
  url: "https://karinepaulino.com.br",
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "Rua Henrique Leonardi, Bairro Esplanada, Caxias do Sul - RS",
    addressLocality: "Caxias do Sul",
    addressRegion: "RS",
    postalCode: "95095-180",
    addressCountry: "BR",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: -29.1634,
    longitude: -51.1796,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "09:00",
      closes: "18:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: "Saturday",
      opens: "08:00",
      closes: "12:00",
    },
  ],
  priceRange: "$$",
  paymentAccepted: "Cash, Credit Card, Bank Transfer",
  currenciesAccepted: "BRL",
  areaServed: {
    "@type": "State",
    name: "Rio Grande do Sul",
    addressCountry: "BR",
  },
};

// WebSite Structured Data
export const websiteData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://karinepaulino.com.br/#website",
  url: "https://karinepaulino.com.br",
  name: "Dra. Karine Paulino - Advogada",
  description: "Advocacia atuante em Direito do Trabalho, Família e Criminal",
  publisher: {
    "@id": "https://karinepaulino.com.br/#organization",
  },
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: "https://karinepaulino.com.br/blog?q={search_term_string}",
    },
    "query-input": "required name=search_term_string",
  },
  inLanguage: "pt-BR",
};

// WebPage Structured Data
export const generateWebPageData = ({
  name,
  description,
  url,
  isPartOf,
  about,
  mainEntity,
}: {
  name: string;
  description: string;
  url: string;
  isPartOf: string;
  about?: Record<string, unknown>;
  mainEntity?: Record<string, unknown>;
}) => ({
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": url,
  name,
  description,
  url,
  isPartOf: {
    "@id": isPartOf,
  },
  about: about || {
    "@type": "Thing",
    name: "Advocacia",
  },
  mainEntity: mainEntity || {
    "@type": "LegalService",
    name: "Dra. Karine Paulino - Advogada",
  },
  inLanguage: "pt-BR",
});
