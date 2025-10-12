import { Metadata } from "next";
import { generateSEOMetadata } from "@/components/SEO";

export const metadata: Metadata = generateSEOMetadata({
  title: "Agendar Consulta - Dra. Karine Paulino | Consulta Online",
  description:
    "Agende sua consulta jurídica com a Dra. Karine Paulino. atuante em Direito do Trabalho, Família e Criminal. Atendimento online e presencial.",
  keywords: [
    "agendar consulta",
    "consulta jurídica",
    "advogada online",
    "Dra. Karine Paulino",
    "consulta jurídica",
    "agendamento online",
  ],
  canonical: "/agendamento",
});

export default function AgendamentoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
