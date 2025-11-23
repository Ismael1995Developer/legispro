import type { Metadata } from "next";
import StructuredData from "@/components/StructuredData";
import { generatePageMetadata } from "@/lib/seo-metadata";
import { env } from "@/config/env";

const PAGE_TITLE = "Alerta de Golpes — Comunicação Oficial";
const PAGE_DESCRIPTION =
  "Saiba como identificar golpes que utilizam indevidamente o nome ou a imagem da Dra. Karine para solicitar pagamentos via WhatsApp. Veja exemplos, canais oficiais e o procedimento correto de cobrança.";

export const metadata: Metadata = generatePageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  canonical: "/alerta-de-golpes",
  type: "article",
  keywords: [
    "golpe whatsapp",
    "golpe pix",
    "falso advogado",
    "uso indevido de imagem",
    "karine paulino golpe",
    "comunicação oficial escritório",
  ],
  images: [
    {
      url: `${env.SITE_URL}/images/social-share-1200x630.webp`,
      width: 1200,
      height: 630,
      alt: "Alerta de golpes utilizando indevidamente a imagem da Dra. Karine",
    },
  ],
});

const faqItems = [
  {
    question: "O escritório faz cobrança por PIX?",
    answer:
      "Não. O escritório da Dra. Karine não faz cobranças por PIX ou qualquer outro meio sem envio prévio de documento formal, como contrato, boleto, fatura ou guia oficial.",
  },
  {
    question: "A Dra. Karine faz contato por números alternativos?",
    answer:
      "Não. O contato é realizado somente pelos canais oficiais divulgados: WhatsApp (54) 99214-3922, e-mail institucional e site oficial.",
  },
  {
    question: "O que é considerado documento formal?",
    answer:
      "São documentos como contrato de honorários, boleto bancário, fatura, guia emitida por tribunal ou termo de autorização assinado. Mensagens de texto sem anexos oficiais não são consideradas documento formal.",
  },
  {
    question: "Se eu já cai em um golpe, o que devo fazer?",
    answer:
      "Entre em contato imediatamente com o escritório pelos canais oficiais, reúna prints e comprovantes de pagamento e registre um boletim de ocorrência na delegacia mais próxima ou pela delegacia virtual do seu estado.",
  },
];

export default function AlertaDeGolpesPage() {
  // O <main> já é fornecido pelo Layout global; aqui usamos apenas uma div
  return (
    <div className="bg-neutral-50 pb-16 pt-8">
      {/* Structured data: FAQ + WebPage */}
      <StructuredData type="faq" data={{ faqs: faqItems }} />
      <StructuredData
        type="webPage"
        data={{
          name: PAGE_TITLE,
          description: PAGE_DESCRIPTION,
          url: `${env.SITE_URL}/alerta-de-golpes`,
        }}
      />

      {/* Hero */}
      <section className="bg-amber-100 border-b border-amber-300">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#7A0A0A]">
              Comunicação oficial do escritório
            </p>
            <h1 className="flex items-start gap-3 text-2xl font-extrabold text-[#2B1208] sm:text-3xl md:text-4xl">
              <span aria-hidden="true" className="text-3xl sm:text-4xl">
                ⚠️
              </span>
              <span>Alerta de Golpes — Proteja-se de Contatos Falsos</span>
            </h1>
            <p className="max-w-3xl text-sm text-[#3b2414] sm:text-base">
              Golpistas estão utilizando indevidamente o nome e a imagem da Dra.
              Karine para solicitar pagamentos via WhatsApp. Nesta página, você
              encontra orientações para reconhecer abordagens falsas,
              identificar os canais oficiais e entender o procedimento correto
              de cobrança.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-sm text-[#3b2414] sm:max-w-xl">
              <p>
                Se você recebeu mensagem suspeita em nome da Dra. Karine, não
                realize nenhum pagamento antes de confirmar pelos canais
                oficiais abaixo.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <a
                href="https://wa.me/5554992143922"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-md bg-[#7A0A0A] px-5 py-2 text-sm font-semibold text-amber-50 shadow-sm transition hover:bg-[#5c0808] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A0A0A] focus-visible:ring-offset-2 focus-visible:ring-offset-amber-100"
              >
                Falar com o Escritório
              </a>
              <span className="text-[11px] text-[#5c3a22]">
                WhatsApp oficial: (54) 99214-3922
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Como o golpe funciona */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
          Como o golpe tem sido aplicado
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-[#3b2414] sm:text-base">
          Criminosos têm se passado pela Dra. Karine ao entrar em contato com
          clientes pelo WhatsApp utilizando foto retirada de perfis públicos.
          Eles simulam atendimentos jurídicos, consultam informações básicas
          disponíveis em plataformas jurídicas e, então, solicitam pagamento
          imediato via PIX, alegando:
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#3b2414] sm:text-base">
          <li>“liberação de processo”</li>
          <li>“custas urgentes”</li>
          <li>“taxa de movimentação processual”</li>
          <li>“emissão de documentos”</li>
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-[#3b2414] sm:text-base">
          O objetivo é induzir a vítima a realizar transferências para contas de
          terceiros que não possuem qualquer vínculo com o escritório.
        </p>
      </section>

      {/* Exemplos genéricos */}
      <section className="bg-white py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
            Exemplos de como os golpistas abordam as vítimas
          </h2>
          <p className="mt-3 text-sm text-[#3b2414] sm:text-base">
            Abaixo estão exemplos genéricos e anonimizados de mensagens
            fraudulentas. As imagens são meramente ilustrativas, com dados
            pessoais removidos e textos simulados.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              "Exemplo genérico de mensagem fraudulenta solicitando PIX.",
              "Abordagem falsa com uso indevido de fotografia profissional.",
              "Mensagem com pedido de pagamento não autorizado pelo escritório.",
            ].map((caption, index) => (
              <figure
                key={index}
                className="relative overflow-hidden rounded-lg border border-amber-200 bg-amber-50/60 shadow-sm"
              >
                <span className="absolute left-2 top-1 z-10 rounded-full bg-[#075E54] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-50">
                  Exemplo de golpe
                </span>
                {/* Mock de tela de WhatsApp com mensagens genéricas */}
                <div className="h-36 bg-[#E5DDD5]">
                  {/* Barra superior do app */}
                  <div className="h-5 bg-[#075E54]" />
                  {/* Área de mensagens genéricas (sem texto real) */}
                  <div className="flex h-[calc(100%-1.25rem)] flex-col justify-center gap-2 px-2">
                    <div className="max-w-[80%] rounded-2xl rounded-bl-sm bg-white/85 px-3 py-2 shadow-sm">
                      <div className="h-2 w-24 rounded-full bg-slate-200" />
                      <div className="mt-1 h-2 w-32 rounded-full bg-slate-200" />
                    </div>
                    <div className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-[#DCF8C6]/85 px-3 py-2 shadow-sm">
                      <div className="h-2 w-28 rounded-full bg-emerald-100" />
                      <div className="mt-1 h-2 w-20 rounded-full bg-emerald-100" />
                    </div>
                    <div className="max-w-[75%] rounded-2xl rounded-bl-sm bg-white/85 px-3 py-2 shadow-sm">
                      <div className="h-2 w-32 rounded-full bg-slate-200" />
                      <div className="mt-1 h-2 w-24 rounded-full bg-slate-200" />
                    </div>
                  </div>
                </div>
                <figcaption className="px-3 py-2 text-[11px] text-[#3b2414] sm:text-xs">
                  {caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Como identificar quando NÃO é o escritório */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
          Como identificar quando NÃO é o escritório
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-[#3b2414] sm:text-base">
          <li>
            Números de telefone que não constam nos canais oficiais do
            escritório.
          </li>
          <li>
            Mensagens com tom de urgência para que o pagamento seja feito
            imediatamente.
          </li>
          <li>
            Erros de ortografia ou linguagem incompatível com comunicação
            profissional.
          </li>
          <li>
            Solicitação de PIX para liberar processos ou “adiantar” tramitações.
          </li>
          <li>
            Falta de envio de documentos formais, como contrato, fatura, boleto
            ou guia oficial do tribunal.
          </li>
        </ul>
      </section>

      {/* Canais oficiais */}
      <section className="bg-white py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
            Canais oficiais de atendimento
          </h2>
          <p className="mt-3 text-sm text-[#3b2414] sm:text-base">
            Utilize sempre os canais abaixo para confirmar qualquer informação
            ou cobrança em nome da Dra. Karine.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 text-sm text-[#3b2414] sm:text-base">
              <p className="font-semibold text-[#2B1208]">WhatsApp</p>
              <p>(54) 99214-3922</p>
              <p className="font-semibold text-[#2B1208] mt-4">E-mail</p>
              <p>advkarinecorreia@gmail.com</p>
            </div>
            <div className="space-y-2 text-sm text-[#3b2414] sm:text-base">
              <p className="font-semibold text-[#2B1208]">Site oficial</p>
              <p>https://karinepaulinoadvocacia.com.br</p>
              <p className="font-semibold text-[#2B1208] mt-4">
                Instagram oficial
              </p>
              <p>@karinepaulinoadvocacia</p>
            </div>
          </div>
        </div>
      </section>

      {/* Procedimento correto de cobrança */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
          Como o escritório realiza suas cobranças
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-[#3b2414] sm:text-base">
          O escritório da Dra. Karine não solicita pagamentos via WhatsApp sem
          envio prévio de documento formal. Os pagamentos, quando devidos,
          seguem estritamente este fluxo:
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#3b2414] sm:text-base">
          <li>O cliente recebe explicação detalhada pelo canal oficial.</li>
          <li>
            Emissão de documento formal: contrato, fatura, boleto ou guia
            emitida por tribunal ou instituição competente.
          </li>
          <li>
            Envio do documento através do WhatsApp oficial ou e-mail
            institucional.
          </li>
          <li>
            Conferência conjunta e confirmação antes de qualquer pagamento.
          </li>
        </ol>
        <p className="mt-3 text-sm font-semibold text-[#7A0A0A] sm:text-base">
          Nunca realizamos solicitações de PIX repentinas ou urgentes.
        </p>
      </section>

      {/* O que fazer se receber mensagens suspeitas */}
      <section className="bg-white py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
            Recebeu uma mensagem suspeita? Veja o que fazer
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-[#3b2414] sm:text-base">
            <li>Não faça nenhum pagamento.</li>
            <li>Não compartilhe documentos pessoais ou dados sensíveis.</li>
            <li>Não envie prints ao contato suspeito.</li>
            <li>Salve o número e, se desejar, bloqueie o contato.</li>
            <li>
              Encaminhe a mensagem imediatamente ao escritório pelos canais
              oficiais para conferência.
            </li>
            <li>
              Se houve prejuízo financeiro, registre boletim de ocorrência na
              delegacia presencial ou virtual.
            </li>
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-[#2B1208] sm:text-2xl">
          Perguntas frequentes sobre golpes
        </h2>
        <div className="mt-4 space-y-4">
          {faqItems.map((item) => (
            <div
              key={item.question}
              className="rounded-lg border border-amber-200 bg-amber-50/60 p-4"
            >
              <h3 className="text-sm font-semibold text-[#2B1208] sm:text-base">
                {item.question}
              </h3>
              <p className="mt-1 text-sm text-[#3b2414] sm:text-base">
                {item.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Aviso legal */}
      <section className="border-t border-amber-200 bg-amber-50 py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs leading-relaxed text-[#5c3a22] sm:text-sm">
            <strong>Aviso Legal:</strong> O uso indevido da imagem e identidade
            profissional da Dra. Karine constitui crime, conforme arts. 171 e
            299 do Código Penal. Em caso de identificação de perfis falsos ou
            mensagens suspeitas usando o nome da Dra. Karine, denuncie
            imediatamente e entre em contato com o escritório pelos canais
            oficiais.
          </p>
        </div>
      </section>
    </div>
  );
}
