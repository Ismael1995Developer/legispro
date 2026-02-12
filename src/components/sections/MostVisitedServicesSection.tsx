"use client";

import { motion } from "framer-motion";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { services, getServiceById } from "@/data/services";
import ServiceCard from "@/components/ServiceCard";

export default function MostVisitedServicesSection() {
  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "MostVisitedServicesSection.tsx:start",
        message: "Component started",
        data: { windowDefined: true },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "A",
      }),
    }).catch(() => {});
  }
  // #endregion

  // Hooks DEVEM ser chamados no nível superior, SEMPRE, sem condições
  const { getMostVisitedServices, hasData } = useUserBehavior();

  // #region agent log
  if (typeof window !== "undefined") {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "MostVisitedServicesSection.tsx:afterHook",
        message: "useUserBehavior called",
        data: {
          hasGetMostVisitedServices: !!getMostVisitedServices,
          hasHasData: hasData !== undefined,
          isFunction: typeof getMostVisitedServices === "function",
        },
        timestamp: Date.now(),
        runId: "run1",
        hypothesisId: "B",
      }),
    }).catch(() => {});
  }
  // #endregion

  // Verificar se as funções estão disponíveis e se há dados
  if (!getMostVisitedServices || typeof getMostVisitedServices !== "function") {
    // #region agent log
    if (typeof window !== "undefined") {
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MostVisitedServicesSection.tsx:noFunction",
            message: "getMostVisitedServices not available",
            data: {},
            timestamp: Date.now(),
            runId: "run1",
            hypothesisId: "C",
          }),
        },
      ).catch(() => {});
    }
    // #endregion
    return null;
  }

  if (!hasData) {
    return null;
  }

  const mostVisited = getMostVisitedServices(3);

  if (!hasData || mostVisited.length === 0) {
    return null;
  }

  const servicesToShow = mostVisited
    .map((item) => getServiceById(item.serviceId))
    .filter((service) => service !== undefined) as typeof services;

  if (servicesToShow.length === 0) return null;

  return (
    <section className="py-24 bg-gradient-to-br from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-primary-dark mb-4">
            Seus Serviços Mais Visitados
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Continue explorando as áreas que mais despertaram seu interesse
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
