import Head from "next/head";

interface SocialMetaTagsProps {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: string;
  siteName?: string;
  locale?: string;
  twitterCard?: string;
  twitterSite?: string;
  twitterCreator?: string;
}

export default function SocialMetaTags({
  title = "Dra. Karine Paulino - Advogada Caxias do Sul",
  description = "Advogada atuante em Direito do Trabalho, Família e Criminal. Consulta e atendimento personalizado em Caxias do Sul.",
  image = "/images/social-share-1200x630.webp",
  url = "https://karinepaulinoadvocacia.com.br",
  type = "website",
  siteName = "Dra. Karine Paulino - Advogada",
  locale = "pt_BR",
  twitterCard = "summary_large_image",
  twitterSite = "@karinepaulino",
  twitterCreator = "@karinepaulino",
}: SocialMetaTagsProps) {
  const fullImageUrl = image.startsWith("http") ? image : `${url}${image}`;
  const fullUrl = url.startsWith("http")
    ? url
    : `https://karinepaulinoadvocacia.com.br${url}`;

  return (
    <Head>
      {/* Open Graph / Facebook */}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={fullUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={fullImageUrl} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={title} />
      <meta property="og:site_name" content={siteName} />
      <meta property="og:locale" content={locale} />

      {/* WhatsApp specific */}
      <meta property="og:image:type" content="image/webp" />
      <meta property="og:image:secure_url" content={fullImageUrl} />

      {/* Twitter */}
      <meta name="twitter:card" content={twitterCard} />
      <meta name="twitter:url" content={fullUrl} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={fullImageUrl} />
      <meta name="twitter:image:alt" content={title} />
      <meta name="twitter:site" content={twitterSite} />
      <meta name="twitter:creator" content={twitterCreator} />

      {/* LinkedIn */}
      <meta property="linkedin:owner" content="karinepaulino" />

      {/* Pinterest */}
      <meta name="pinterest-rich-pin" content="true" />
      <meta
        property="article:publisher"
        content="https://www.facebook.com/karinepaulino"
      />

      {/* Additional meta tags for better social sharing */}
      <meta name="theme-color" content="#1e40af" />
      <meta name="msapplication-TileColor" content="#1e40af" />
      <meta name="msapplication-config" content="/browserconfig.xml" />

      {/* Apple specific */}
      <meta name="apple-mobile-web-app-title" content="Dra. Karine Paulino" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    </Head>
  );
}
