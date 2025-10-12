import type { Metadata } from "next";
import ContactForm from "@/components/ContactForm";
import { Toaster } from "react-hot-toast";
import { generateSEOMetadata } from "@/components/SEO";

export const metadata: Metadata = generateSEOMetadata({
  title: "Contato - Dra. Karine Paulino | Agende sua Consulta",
  description:
    "Entre em contato com a Dra. Karine Paulino para agendar sua consulta. atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760.",
  keywords: [
    "contato advogada",
    "consulta jurídica",
    "agendar consulta",
    "Dra. Karine Paulino",
    "advogada São Paulo",
  ],
  canonical: "/contato",
});

export default function ContatoPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Entre em Contato
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Agende sua consulta ou tire suas dúvidas. Estamos aqui para
              ajudá-lo com suas questões jurídicas.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <ContactForm />
      </div>

      <Toaster position="top-right" />
    </div>
  );
}
