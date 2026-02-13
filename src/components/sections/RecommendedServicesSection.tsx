"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { services, getServiceById } from "@/data/services";
import ServiceCard from "@/components/ServiceCard";

function RecommendedServicesSection() {
  // Hooks DEVEM ser chamados no nível superior, SEMPRE, sem condições
  const { getRecommendedServices, hasData } = useUserBehavior();

  // Memoizar o cálculo dos serviços recomendados para evitar recálculos desnecessários
  const servicesToShow = useMemo(() => {
    // Verificar se as funções estão disponíveis e se há dados
    if (
      !getRecommendedServices ||
      typeof getRecommendedServices !== "function"
    ) {
      return [];
    }

    if (!hasData) {
      return [];
    }

    const recommendedIds = getRecommendedServices([], 3);

    if (!hasData || recommendedIds.length === 0) {
      return [];
    }

    return recommendedIds
      .map((id) => getServiceById(id))
      .filter((service) => service !== undefined) as typeof services;
  }, [getRecommendedServices, hasData]);

  if (servicesToShow.length === 0) return null;

  return (
    <section className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-primary-dark mb-4">
            Você Também Pode Gostar
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Com base no seu interesse, você pode se interessar por estas áreas
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {servicesToShow.map((service, index) => (
            <motion.div
              key={service.id}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              viewport={{ once: true }}
            >
              <ServiceCard
                title={service.title}
                description={service.description}
                href={service.href}
                icon={service.icon}
                features={service.features}
                isHighlighted={service.isHighlighted}
              />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Memoizar o componente para evitar re-renders desnecessários
export default RecommendedServicesSection;
