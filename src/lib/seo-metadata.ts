import { Metadata } from 'next';
import { env } from '@/config/env';

// Configurações de SEO centralizadas
export const defaultMetadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: {
    default:
      'Dra. Karine Paulino - Advogada | Direito Trabalho, Família e Criminal',
    template: '%s | Dra. Karine Paulino - Advogada',
  },
  description:
    'Advogada Atuante em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes. OAB/RS 137.760. Agende sua consulta!',
  keywords: [
    'advogada',
    'direito do trabalho',
    'direito de família',
    'direito criminal',
    'direito previdenciário',
    'direito civil',
    'direito empresarial',
    'advogado caxias do sul',
    'advogado Bento Gonçalves',
    'advogado São Marcos',
    'advogado Bento Gonçalves',
    'advogado Flores da Cunha',
    'advogado Bom Princípio',
    'advogado São José do Norte',
    'advogado Caxias do Sul',
    'advogado Viamão',
    'advogado Canoas',
    'advogado Novo Hamburgo',
    'advogado Gramado',
    'advogado Santa Maria',
    'advogado São Leopoldo',
    'advogado Pelotas',
    'advogado Santa Cruz do Sul',
    'advogado Jaguarão',
    'advogado São Marcos',
    'advogado rio grande do sul',
    'oab rs 137.760',
    'karine paulino',
    'advogado trabalhista',
    'advogado criminalista',
    'advogado de família',
    'consultoria jurídica',
    'assessoria jurídica',
    'advocacia preventiva',
    'direitos trabalhistas',
    'verbas rescisórias',
    'acidente de trabalho',
    'assédio moral',
    'divórcio',
    'guarda de filhos',
    'pensão alimentícia',
    'direitos previdenciários',
    'aposentadoria',
    'auxílio doença',
    'defesa criminal',
    'habeas corpus',
    'medidas protetivas',
  ],
  authors: [
    { name: 'Dra. Karine Paulino', url: 'https://karinepaulino.com.br' },
  ],
  creator: 'Dra. Karine Paulino',
  publisher: 'Dra. Karine Paulino',
  applicationName: 'Dra. Karine Paulino - Advogada',
  generator: 'Next.js',
  referrer: 'origin-when-cross-origin',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: env.SITE_URL,
    languages: {
      'pt-BR': env.SITE_URL,
    },
  },
  openGraph: {
    title:
      'Dra. Karine Paulino - Advogada | Direito Trabalho, Família e Criminal',
    description:
      'Advogada atuante em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes. OAB/RS 137.760.',
    url: env.SITE_URL,
    siteName: 'Dra. Karine Paulino - Advogada',
    locale: 'pt_BR',
    type: 'website',
    countryName: 'Brasil',
    images: [
      {
        url: `${env.SITE_URL}/images/logokarinepaulino.svg`,
        width: 500,
        height: 500,
        alt: 'Dra. Karine Paulino - Advogada OAB/RS 137.760',
        type: 'image/svg+xml',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title:
      'Dra. Karine Paulino - Advogada | Direito Trabalho, Família e Criminal',
    description:
      'Advogada atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760. Agende sua consulta!',
    images: [`${env.SITE_URL}/images/logokarinepaulino.svg`],
    creator: '@karinepaulino',
    site: '@karinepaulino',
  },
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    google: env.GOOGLE_SITE_VERIFICATION,
  },
  category: 'Legal Services',
  classification: 'Advocacia',
  other: {
    'geo.region': 'BR-RS',
    'geo.placename': 'Caxias do Sul',
    'geo.position': '-29.1634;-51.1796',
    ICBM: '-29.1634, -51.1796',
    'DC.title': 'Dra. Karine Paulino - Advogada',
    'DC.creator': 'Dra. Karine Paulino',
    'DC.subject':
      'Advocacia, Direito do Trabalho, Direito de Família, Direito Criminal',
    'DC.description':
      'Advogada atuante em Direito do Trabalho, Família e Criminal',
    'DC.publisher': 'Dra. Karine Paulino',
    'DC.contributor': 'Dra. Karine Paulino',
    'DC.date': '2024-01-15',
    'DC.type': 'Service',
    'DC.format': 'text/html',
    'DC.identifier': env.SITE_URL,
    'DC.source': env.SITE_URL,
    'DC.language': 'pt-BR',
    'DC.relation': env.SITE_URL,
    'DC.coverage': 'Brasil',
    'DC.rights': '© 2024 Dra. Karine Paulino. Todos os direitos reservados.',
  },
};

// Função para gerar metadata específica por página
export function generatePageMetadata({
  title,
  description,
  keywords = [],
  canonical,
  images,
  type = 'website',
}: {
  title: string;
  description: string;
  keywords?: string[];
  canonical?: string;
  images?: Array<{
    url: string;
    width?: number;
    height?: number;
    alt: string;
    type?: string;
  }>;
  type?: 'website' | 'article' | 'profile';
}): Metadata {
  const fullTitle = `${title} | Dra. Karine Paulino - Advogada`;
  const fullKeywords = [...defaultMetadata.keywords!, ...keywords];
  const fullImages = images || defaultMetadata.openGraph?.images;

  // Converter imagens para array de strings para Twitter
  const twitterImages = Array.isArray(fullImages)
    ? fullImages.map(img => {
        if (typeof img === 'string') return img;
        if (img instanceof URL) return img.toString();
        return 'url' in img ? img.url : '';
      })
    : fullImages
      ? [
          typeof fullImages === 'string'
            ? fullImages
            : fullImages instanceof URL
              ? fullImages.toString()
              : 'url' in fullImages
                ? fullImages.url
                : '',
        ]
      : [];

  return {
    title: fullTitle,
    description,
    keywords: fullKeywords,
    authors: defaultMetadata.authors,
    creator: defaultMetadata.creator,
    publisher: defaultMetadata.publisher,
    applicationName: defaultMetadata.applicationName,
    generator: defaultMetadata.generator,
    referrer: defaultMetadata.referrer,
    formatDetection: defaultMetadata.formatDetection,
    alternates: {
      canonical: canonical || `${env.SITE_URL}${canonical}`,
      languages: defaultMetadata.alternates?.languages,
    },
    openGraph: {
      ...defaultMetadata.openGraph,
      title: fullTitle,
      description,
      type,
      images: fullImages,
    },
    twitter: {
      ...defaultMetadata.twitter,
      title: fullTitle,
      description,
      images: twitterImages,
    },
    robots: defaultMetadata.robots,
    verification: defaultMetadata.verification,
    category: defaultMetadata.category,
    classification: defaultMetadata.classification,
    other: defaultMetadata.other,
  };
}

// Metadata específicas para serviços
export const serviceMetadata = {
  trabalho: generatePageMetadata({
    title: 'Direito do Trabalho',
    description:
      'Advocacia atuante em Direito do Trabalho. Acidentes de trabalho, verbas rescisórias, assédio moral e consultoria empresarial. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito trabalhista',
      'acidente trabalho',
      'verbas rescisórias',
      'assédio moral',
      'consultoria empresarial',
    ],
    canonical: '/servicos/trabalho',
  }),

  familia: generatePageMetadata({
    title: 'Direito de Família',
    description:
      'Advocacia atuante em Direito de Família. Divórcio, guarda de filhos, pensão alimentícia e regulamentação de visitas. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito família',
      'divórcio',
      'guarda filhos',
      'pensão alimentícia',
      'regulamentação visitas',
    ],
    canonical: '/servicos/familia',
  }),

  criminal: generatePageMetadata({
    title: 'Direito Criminal',
    description:
      'Advocacia atuante em Direito Criminal. Defesa criminal, habeas corpus, medidas protetivas e execução penal. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito criminal',
      'defesa criminal',
      'habeas corpus',
      'medidas protetivas',
      'execução penal',
    ],
    canonical: '/servicos/criminal',
  }),

  previdenciario: generatePageMetadata({
    title: 'Direito Previdenciário',
    description:
      'Advocacia atuante em Direito Previdenciário. Aposentadorias, auxílio doença, BPC/LOAS e ações contra INSS. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito previdenciário',
      'aposentadoria',
      'auxílio doença',
      'bpc loas',
      'ações inss',
    ],
    canonical: '/servicos/previdenciario',
  }),

  civil: generatePageMetadata({
    title: 'Direito Civil',
    description:
      'Advocacia atuante em Direito Civil. Cobrança de dívidas, indenização por danos e negativação indevida. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito civil',
      'cobrança dívidas',
      'indenização danos',
      'negativação indevida',
    ],
    canonical: '/servicos/civel',
  }),

  empresarial: generatePageMetadata({
    title: 'Direito Empresarial',
    description:
      'Advocacia atuante em Direito Empresarial. Consultoria jurídica empresarial, contratos e compliance. Dra. Karine Paulino - OAB/RS 137.760.',
    keywords: [
      'direito empresarial',
      'consultoria jurídica',
      'contratos empresariais',
      'compliance',
    ],
    canonical: '/servicos/empresarial',
  }),
};

// Metadata para páginas institucionais
export const institutionalMetadata = {
  quemSomos: generatePageMetadata({
    title: 'Quem Somos',
    description:
      'Conheça a Dra. Karine Paulino, advogada atuante em Direito do Trabalho, Família e Criminal. Mais de 3 anos de experiência. OAB/RS 137.760.',
    keywords: [
      'quem somos',
      'sobre',
      'experiência',
      'especialização',
      'missão',
      'visão',
    ],
    canonical: '/quem-somos',
  }),

  servicos: generatePageMetadata({
    title: 'Nossos Serviços',
    description:
      'Conheça todos os serviços jurídicos oferecidos pela Dra. Karine Paulino. Direito do Trabalho, Família, Criminal, Previdenciário, Civil e Empresarial.',
    keywords: [
      'serviços',
      'advocacia',
      'consultoria jurídica',
      'assessoria jurídica',
    ],
    canonical: '/servicos',
  }),

  contato: generatePageMetadata({
    title: 'Contato',
    description:
      'Entre em contato com a Dra. Karine Paulino. Agende sua consulta jurídica. Atendimento presencial e online. OAB/RS 137.760.',
    keywords: ['contato', 'consulta', 'agendamento', 'atendimento', 'whatsapp'],
    canonical: '/contato',
  }),

  agendamento: generatePageMetadata({
    title: 'Agendamento',
    description:
      'Agende sua consulta jurídica com a Dra. Karine Paulino. Sistema de agendamento online. Direito do Trabalho, Família e Criminal.',
    keywords: [
      'agendamento',
      'consulta jurídica',
      'marcar consulta',
      'sistema agendamento',
    ],
    canonical: '/agendamento',
  }),

  blog: generatePageMetadata({
    title: 'Blog Jurídico',
    description:
      'Blog jurídico da Dra. Karine Paulino. Artigos sobre Direito do Trabalho, Família, Criminal e Previdenciário. Informações e atualizações do mundo jurídico.',
    keywords: [
      'blog jurídico',
      'artigos jurídicos',
      'informações jurídicas',
      'atualizações',
    ],
    canonical: '/blog',
  }),
};
