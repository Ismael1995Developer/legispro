import type { Metadata } from "next";
import CidadeTemplate from "@/components/pages/CidadeTemplate";
import { cidadesData } from "@/data/cidades";

const cidadeInfo = cidadesData["sao-sebastiao-do-cai"];

export const metadata: Metadata = {
  title: `${cidadeInfo.titulo} | Dra. Karine Paulino OAB/RS 137.760`,
  description: cidadeInfo.descricao,
  keywords: cidadeInfo.keywords,
  alternates: {
    canonical:
      "https://karinepaulinoadvocacia.com.br/atuacao/sao-sebastiao-do-cai",
  },
  openGraph: {
    title: `${cidadeInfo.titulo} | Dra. Karine Paulino`,
    description: cidadeInfo.descricao,
    url: "https://karinepaulinoadvocacia.com.br/atuacao/sao-sebastiao-do-cai",
    siteName: "Dra. Karine Paulino Advogada",
    type: "website",
    locale: "pt_BR",
    images: [
      {
        url: "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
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
    images: [
      "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
    ],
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
