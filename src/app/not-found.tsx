import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from "@/components/ui/buttons";

export const metadata: Metadata = {
  title: "Página Não Encontrada - 404 | Dra. Karine Paulino",
  description:
    "A página que você está procurando não foi encontrada. Retorne à página inicial ou entre em contato conosco.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: "#8B0000" }}
    >
      <div className="max-w-2xl mx-auto text-center">
        {/* Logo */}
        <div className="mb-8">
          <Image
            src="/images/logo-tranparente-e-circular.webp"
            alt="Dra. Karine Paulino - Advogada"
            width={120}
            height={120}
            className="mx-auto mb-4"
            priority
          />
          <h1 className="text-2xl font-bold text-white mb-2">
            Dra. Karine Paulino
          </h1>
          <p className="text-neutral-light text-sm">OAB/RS 137.760</p>
        </div>

        {/* Erro 404 */}
        <div className="mb-8">
          <h2 className="text-8xl font-bold text-secondary mb-4">404</h2>
          <h3 className="text-3xl font-bold text-white mb-4">
            Página Não Encontrada
          </h3>
          <p className="text-lg text-neutral-light mb-6 leading-relaxed">
            A página que você está procurando não existe ou foi movida. Não se
            preocupe, estamos aqui para ajudar!
          </p>
        </div>

        {/* Botões de Ação */}
        <div className="space-y-4 sm:space-y-0 sm:space-x-4 sm:flex sm:justify-center">
          <Link
            href="/"
            className="inline-block bg-secondary text-primary-dark px-8 py-4 rounded-lg font-bold hover:bg-secondary-dark transition-all duration-200 text-center shadow-lg hover:shadow-xl transform hover:-translate-y-1"
          >
            Voltar ao Início
          </Link>

          <Link
            href="/contato"
            className="inline-block border-2 border-white text-white px-8 py-4 rounded-lg font-bold hover:bg-white hover:text-primary-dark transition-all duration-200 text-center shadow-lg hover:shadow-xl transform hover:-translate-y-1"
          >
            Entrar em Contato
          </Link>
        </div>

        {/* Links Úteis */}
        <div className="mt-12 pt-8 border-t border-white/20">
          <p className="text-neutral-light mb-4">
            Ou acesse uma dessas páginas:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <NossosServicosButton variant="text" />
            <Link
              href="/quem-somos"
              className="text-white hover:text-secondary transition-colors duration-200 py-2"
            >
              → Quem Somos
            </Link>
            <Link
              href="/blog"
              className="text-white hover:text-secondary transition-colors duration-200 py-2"
            >
              → Entenda Seus Direitos
            </Link>
            <AgendarConsultaButton variant="outline" />
          </div>
        </div>

        {/* Informações de Contato */}
        <div className="mt-12 pt-8 border-t border-white/20">
          <p className="text-neutral-light text-sm mb-2">
            Precisa de ajuda? Entre em contato:
          </p>
          <div className="space-y-2 text-sm text-white">
            <p>📞 WhatsApp: (54) 99214-3922</p>
            <p>📧 Email: contato@karinepaulinoadvocacia.com.br</p>
            <p>
              📍 Rua Marquês do Herval, 1439 - Sala 303 - Centro Caxias do Sul -
              RS 95020-261 Brasil
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
