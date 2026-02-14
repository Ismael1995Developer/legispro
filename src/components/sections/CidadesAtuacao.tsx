"use client";

import Link from "next/link";
import { MapPin, ArrowRight, Scale } from "lucide-react";
import { cidadesData } from "@/data/cidades";

export default function CidadesAtuacao() {
  // Função para extrair descrição persuasiva do contexto
  const getDescricao = (contexto: string | undefined): string => {
    if (!contexto) {
      return "Atendimento especializado em Direito do Trabalho com experiência local e qualidade jurídica comprovada.";
    }

    // Pegar as primeiras 2-3 frases do contexto para manter persuasão e tamanho adequado
    const frases = contexto.split(".").filter((f) => f.trim().length > 0);

    // Se tiver 2 ou mais frases, pegar as primeiras 2
    if (frases.length >= 2) {
      return `${frases[0]}. ${frases[1]}.`;
    }

    // Se tiver apenas 1 frase, usar ela completa
    return frases[0] ? `${frases[0]}.` : contexto;
  };


  const cidades = [
    {
      nome: "Caxias do Sul",
      slug: "caxias-do-sul",
      destaque: true,
      tipoDireito: "Direito Trabalhista",
      descricao:
        "Caxias do Sul é a maior cidade da Serra Gaúcha, com forte economia baseada em indústria metalúrgica, automotiva e comércio. Nossa atuação oferece suporte jurídico completo em Direito do Trabalho para trabalhadores e empresas da região.",
    },
    {
      nome: "Flores da Cunha",
      slug: "flores-da-cunha",
      destaque: false,
      tipoDireito: "Direito de Família",
      descricao: getDescricao(cidadesData["flores-da-cunha"]?.contexto),
    },
    {
      nome: "São Marcos",
      slug: "sao-marcos",
      destaque: false,
      tipoDireito: "Direito Criminal",
      descricao: getDescricao(cidadesData["sao-marcos"]?.contexto),
    },
    {
      nome: "Bento Gonçalves",
      slug: "bento-goncalves",
      destaque: false,
      tipoDireito: "Direito Civil",
      descricao: getDescricao(cidadesData["bento-goncalves"]?.contexto),
    },
    {
      nome: "Farroupilha",
      slug: "farroupilha",
      destaque: false,
      tipoDireito: "Direito Previdenciário",
      descricao: getDescricao(cidadesData.farroupilha?.contexto),
    },
    {
      nome: "Antônio Prado",
      slug: "antonio-prado",
      destaque: false,
      tipoDireito: "Direito Empresarial",
      descricao: getDescricao(cidadesData["antonio-prado"]?.contexto),
    },
    {
      nome: "Capão da Canoa",
      slug: "capao-da-canoa",
      destaque: false,
      tipoDireito: "Direito Trabalhista",
      descricao: getDescricao(cidadesData["capao-da-canoa"]?.contexto),
    },
    {
      nome: "São Sebastião do Cai",
      slug: "sao-sebastiao-do-cai",
      destaque: false,
      tipoDireito: "Direito de Família",
      descricao: getDescricao(cidadesData["sao-sebastiao-do-cai"]?.contexto),
    },
    {
      nome: "Nova Petrópolis",
      slug: "nova-petropolis",
      destaque: false,
      tipoDireito: "Direito Criminal",
      descricao: getDescricao(cidadesData["nova-petropolis"]?.contexto),
    },
    {
      nome: "Garibaldi",
      slug: "garibaldi",
      destaque: false,
      tipoDireito: "Direito Civil",
      descricao: getDescricao(cidadesData.garibaldi?.contexto),
    },
    {
      nome: "Carlos Barbosa",
      slug: "carlos-barbosa",
      destaque: false,
      tipoDireito: "Direito Previdenciário",
      descricao: getDescricao(cidadesData["carlos-barbosa"]?.contexto),
    },
  ];

  return (
    <section
      className="py-16 bg-gradient-to-br from-gray-50 to-white"
      aria-label="Regiões de Atuação"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center p-2 bg-primary rounded-full mb-4">
            <MapPin className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
            Atuação em Direito Trabalhista
          </h2>
          <p className="text-lg text-gray-600 max-w-3xl mx-auto">
            Atendimento especializado em Direito do Trabalho na Serra Gaúcha,
            Litoral Norte e região. Experiência local com qualidade jurídica.
          </p>
        </div>

        {/* Grid de Cidades */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cidades.map((cidade) => (
            <div key={cidade.slug}>
              <Link
                href={`/atuacao/${cidade.slug}`}
                className={`block group relative overflow-hidden rounded-xl transition-all duration-300 hover:shadow-xl ${
                  cidade.destaque
                    ? "bg-gradient-to-br from-primary to-primary-dark text-white"
                    : "bg-white border-2 border-gray-200 hover:border-primary"
                }`}
              >
                <div className="p-6">
                  {/* Nome da Cidade */}
                  <h3
                    className={`text-lg font-bold mb-3 ${
                      cidade.destaque ? "text-white" : "text-gray-900"
                    }`}
                  >
                    {cidade.nome}
                  </h3>

                  {/* Descrição */}
                  {cidade.descricao && (
                    <p
                      className={`text-sm mb-4 leading-relaxed ${
                        cidade.destaque ? "text-white/90" : "text-gray-600"
                      }`}
                    >
                      {cidade.descricao}
                    </p>
                  )}

                  {/* Badge */}
                  <div className="inline-flex items-center text-xs font-medium px-2 py-1 rounded-full mb-4 bg-primary text-white">
                    <Scale className="w-3 h-3 mr-1" />
                    {cidade.tipoDireito || "Direito Trabalhista"}
                  </div>

                  {/* Link */}
                  <div
                    className={`flex items-center text-sm font-medium ${
                      cidade.destaque
                        ? "text-white"
                        : "text-primary group-hover:text-primary-dark"
                    }`}
                  >
                    Saiba mais
                    <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>

                {/* Decoração */}
                {cidade.destaque && (
                  <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10"></div>
                )}
              </Link>
            </div>
          ))}
        </div>

        {/* Footer da Seção */}
        <div className="text-center mt-10">
          <p className="text-sm text-gray-600">
            <strong className="text-gray-900">OAB/RS 137.760</strong> - Atuação
            ética e profissional em toda a região
          </p>
        </div>
      </div>
    </section>
  );
}
