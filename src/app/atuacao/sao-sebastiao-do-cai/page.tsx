import type { Metadata } from "next";
import CidadeTemplate from "@/components/pages/CidadeTemplate";
import { cidadesData } from "@/data/cidades";
import { env } from "@/config/env";

const cidadeInfo = cidadesData["sao-sebastiao-do-cai"];

export const metadata: Metadata = {
  title: `${cidadeInfo.titulo} | Direitos do Trabalhador`,
  description: cidadeInfo.descricao,
  keywords: cidadeInfo.keywords,
  alternates: {
    canonical: `${env.SITE_URL}/atuacao/sao-sebastiao-do-cai`,
  },
  openGraph: {
    title: `${cidadeInfo.titulo} | Dra. Karine Paulino`,
    description: cidadeInfo.descricao,
    url: `${env.SITE_URL}/atuacao/sao-sebastiao-do-cai`,
    siteName: "Dra. Karine Paulino Advogada",
    type: "website",
    locale: "pt_BR",
    images: [
      {
        url: `${env.SITE_URL}/images/foto-karine-home-page.webp`,
        width: 1200,
        height: 630,
        alt: `${cidadeInfo.titulo} - Dra. Karine Paulino`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${cidadeInfo.titulo} | Dra. Karine Paulino`,
    description: cidadeInfo.descricao,
    images: [`${env.SITE_URL}/images/foto-karine-home-page.webp`],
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
  other: {
    "geo.region": "BR-RS",
    "geo.placename": cidadeInfo.nome,
  },
};

export default function SaoSebastiaoDoCaiPage() {
  return <CidadeTemplate cidade={cidadeInfo} slug="sao-sebastiao-do-cai" />;
}
