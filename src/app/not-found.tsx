import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Página Não Encontrada - 404 | LegisPro",
  description: "A página que você está procurando não foi encontrada.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gray-900">
      <div className="max-w-md mx-auto text-center">
        <h1 className="text-6xl font-bold text-white mb-4">404</h1>
        <h2 className="text-2xl font-semibold text-gray-200 mb-4">
          Página não encontrada
        </h2>
        <p className="text-gray-400 mb-8">
          A página que você está procurando não existe ou foi movida.
        </p>
        <Link
          href="/painel/login"
          className="inline-block bg-white text-gray-900 px-6 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors"
        >
          Ir para o login
        </Link>
      </div>
    </div>
  );
}
