import React from "react";
import {
  ResponsiveContainer,
  ResponsiveGrid,
  ResponsiveText,
} from "./ResponsiveContainer";
import { ResponsiveButton, ResponsiveIconButton } from "./ResponsiveButton";
import { ResponsiveNavigation, ResponsiveCard } from "./ResponsiveNavigation";
import { useDevice } from "@/hooks/useDevice";
import { Calendar, MessageCircle, Phone } from "lucide-react";

// Exemplo de uso dos componentes responsivos
export function ResponsiveExamples() {
  const { isMobile, isTablet, isDesktop } = useDevice();

  const navigationItems = [
    { name: "Início", href: "/" },
    { name: "Serviços", href: "/servicos" },
    { name: "Sobre", href: "/quem-somos" },
    { name: "Contato", href: "/contato" },
  ];

  return (
    <ResponsiveContainer maxWidth="xl" padding="lg" spacing="lg">
      <div className="space-y-12">
        {/* Header com navegação responsiva */}
        <header className="bg-white shadow-sm">
          <ResponsiveNavigation
            items={navigationItems}
            logo={
              <div className="text-xl font-bold text-primary-dark">
                Dra. Karine Paulino
              </div>
            }
          />
        </header>

        {/* Seção de estatísticas responsiva */}
        <section className="py-12 bg-gray-50">
          <ResponsiveContainer>
            <div className="text-center mb-8">
              <ResponsiveText
                size={{
                  mobile: "text-2xl",
                  tablet: "text-3xl",
                  desktop: "text-4xl",
                }}
                className="font-bold text-primary-dark mb-4"
              >
                Nossos Números
              </ResponsiveText>
              <ResponsiveText
                size={{
                  mobile: "text-sm",
                  tablet: "text-base",
                  desktop: "text-lg",
                }}
                className="text-gray-600"
              >
                Resultados que comprovam nossa excelência
              </ResponsiveText>
            </div>

            <ResponsiveGrid
              cols={{ mobile: 2, tablet: 4, desktop: 4 }}
              gap="lg"
            >
              <ResponsiveCard className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">3+</div>
                <div className="text-sm text-gray-600">Anos de Experiência</div>
              </ResponsiveCard>

              <ResponsiveCard className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">58+</div>
                <div className="text-sm text-gray-600">Casos Resolvidos</div>
              </ResponsiveCard>

              <ResponsiveCard className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">98%</div>
                <div className="text-sm text-gray-600">Taxa de Sucesso</div>
              </ResponsiveCard>

              <ResponsiveCard className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">24h</div>
                <div className="text-sm text-gray-600">Resposta Garantida</div>
              </ResponsiveCard>
            </ResponsiveGrid>
          </ResponsiveContainer>
        </section>

        {/* Botões responsivos */}
        <section className="py-12">
          <ResponsiveContainer>
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold text-primary-dark mb-4">
                Entre em Contato
              </h2>
              <p className="text-gray-600">
                Escolha a forma mais conveniente para você
              </p>
            </div>

            <ResponsiveGrid
              cols={{ mobile: 1, tablet: 3, desktop: 3 }}
              gap="md"
            >
              <ResponsiveCard className="text-center">
                <Phone className="w-8 h-8 text-primary mx-auto mb-4" />
                <h3 className="font-semibold text-gray-900 mb-2">Telefone</h3>
                <p className="text-sm text-gray-600 mb-4">(54) 9214-3922</p>
                <ResponsiveButton variant="primary" fullWidth>
                  Ligar Agora
                </ResponsiveButton>
              </ResponsiveCard>

              <ResponsiveCard className="text-center">
                <MessageCircle className="w-8 h-8 text-primary mx-auto mb-4" />
                <h3 className="font-semibold text-gray-900 mb-2">WhatsApp</h3>
                <p className="text-sm text-gray-600 mb-4">Resposta rápida</p>
                <ResponsiveButton variant="secondary" fullWidth>
                  Enviar Mensagem
                </ResponsiveButton>
              </ResponsiveCard>

              <ResponsiveCard className="text-center">
                <Calendar className="w-8 h-8 text-primary mx-auto mb-4" />
                <h3 className="font-semibold text-gray-900 mb-2">
                  Agendamento
                </h3>
                <p className="text-sm text-gray-600 mb-4">
                  Marque sua consulta
                </p>
                <ResponsiveButton variant="outline" fullWidth>
                  Agendar Consulta
                </ResponsiveButton>
              </ResponsiveCard>
            </ResponsiveGrid>
          </ResponsiveContainer>
        </section>

        {/* Botões com ícones responsivos */}
        <section className="py-12 bg-gray-50">
          <ResponsiveContainer>
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold text-primary-dark mb-4">
                Ações Rápidas
              </h2>
            </div>

            <div className="flex flex-wrap justify-center gap-4">
              <ResponsiveIconButton
                icon={<Phone className="w-5 h-5" />}
                label="Ligar"
                variant="primary"
              />

              <ResponsiveIconButton
                icon={<MessageCircle className="w-5 h-5" />}
                label="WhatsApp"
                variant="secondary"
              />

              <ResponsiveIconButton
                icon={<Calendar className="w-5 h-5" />}
                label="Agendar"
                variant="outline"
              />
            </div>
          </ResponsiveContainer>
        </section>

        {/* Informações do dispositivo atual (para debug) */}
        <section className="py-8 bg-blue-50">
          <ResponsiveContainer>
            <ResponsiveCard>
              <h3 className="font-semibold text-gray-900 mb-4">
                Informações do Dispositivo
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-medium">Mobile:</span>{" "}
                  {isMobile ? "Sim" : "Não"}
                </div>
                <div>
                  <span className="font-medium">Tablet:</span>{" "}
                  {isTablet ? "Sim" : "Não"}
                </div>
                <div>
                  <span className="font-medium">Desktop:</span>{" "}
                  {isDesktop ? "Sim" : "Não"}
                </div>
              </div>
            </ResponsiveCard>
          </ResponsiveContainer>
        </section>
      </div>
    </ResponsiveContainer>
  );
}
