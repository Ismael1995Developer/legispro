import type { Metadata } from "next";
import "./globals.css";
import "../styles/fonts.css";
import PerformanceOptimizer from "@/components/PerformanceOptimizer";
import PerformanceMonitor from "@/components/PerformanceMonitor";
import CookieBanner from "@/components/CookieBanner";
import ConditionalScripts from "@/components/ConditionalScripts";
import CriticalCSS from "@/components/CriticalCSS";
import ResourcePreloader from "@/components/ResourcePreloader";
import GoogleAnalyticsClient from "@/components/GoogleAnalyticsClient";
import PageViewTrackerClient from "@/components/PageViewTrackerClient";
import BehaviorTrackerClient from "@/components/BehaviorTrackerClient";
import BehaviorIntelligenceProvider from "@/components/BehaviorIntelligenceProvider";
import { env } from "@/config/env";
import { BRAND, BRAND_COLORS } from "@/config/brand";

// Viewport deve ser exportado separadamente no Next.js 15
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // <meta name="theme-color">; mesmo valor do manifest.json.
  themeColor: BRAND_COLORS.navy,
};

export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: {
    default: "LegisPro",
    template: "%s | LegisPro",
  },
  description: "LegisPro — sistema de gestão jurídica multi-tenant.",
  authors: [{ name: "LegisPro" }],
  creator: "LegisPro",
  publisher: "LegisPro",
  robots: {
    index: false,
    follow: false,
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: BRAND.icons.favicon, sizes: "any" },
      { url: BRAND.icons.favicon32, sizes: "32x32", type: "image/png" },
      { url: BRAND.icons.icon192, sizes: "192x192", type: "image/png" },
    ],
    apple: { url: BRAND.icons.apple, sizes: "180x180" },
  },
  alternates: {
    // Canonical removido do global - será definido por página
    languages: {
      "pt-BR": env.SITE_URL,
      "x-default": env.SITE_URL,
    },
  },
  verification: {
    google: env.GOOGLE_SITE_VERIFICATION || undefined,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" data-scroll-behavior="smooth">
      <head>
        {/* Hreflang Tags - SEO Internacional */}
        <link rel="alternate" hrefLang="pt-BR" href={env.SITE_URL} />
        <link rel="alternate" hrefLang="x-default" href={env.SITE_URL} />

        {/* Preconnect removido: Google Analytics carrega apenas após consentimento, não precisa de preconnect inicial */}

        {/* Preload de fontes críticas - Reduz LCP delay e critical path latency */}
        {/* Fonte Nunito-Light é usada no Hero (elemento LCP) */}
        <link
          rel="preload"
          href="/fonts/Nunito-Light_10_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Fontes Lato são usadas em todo o site */}
        <link
          rel="preload"
          href="/fonts/Lato-Regular_8_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Lato-Bold_3_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Google Analytics - Inicializar apenas dataLayer no head */}
        {/* Script será carregado apenas após consentimento para melhor performance */}
        {/* suppressHydrationWarning necessário porque new Date() gera valores diferentes entre servidor e cliente */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              // Script será carregado dinamicamente após consentimento
            `,
          }}
        />

        {/* Preload da imagem LCP: NÃO fazer manualmente aqui.
            O <Image priority> do Hero já gera o preload correto (com
            imagesrcset do /_next/image). Um preload manual de caminho cru
            apontava para .webp enquanto o Hero renderiza via otimizador,
            causando download desperdiçado + warning de "preload não usado". */}

        {/* Lora (serif) NÃO é preloaded: não aparece no above-the-fold
            (é usada em artigos do blog). Preload aqui competia banda com a
            imagem LCP. Carrega via @font-face com font-display: swap. */}

        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className="font-sans antialiased">
        <BehaviorIntelligenceProvider>
          {/* Skip to Content - Acessibilidade */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-white focus:rounded-lg focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          >
            Pular para o conteúdo principal
          </a>

          <CriticalCSS />
          <ResourcePreloader />
          {/* DESABILITADO: AccessibilityAudit causa violações de setTimeout via polyfill requestidlecallback */}
          {/* {process.env.NODE_ENV === "development" && <AccessibilityAudit />} */}
          <PerformanceOptimizer />
          <PerformanceMonitor />
          <GoogleAnalyticsClient />
          <ConditionalScripts />
          {children}
          <CookieBanner />
          <PageViewTrackerClient />
          <BehaviorTrackerClient />
        </BehaviorIntelligenceProvider>
      </body>
    </html>
  );
}
