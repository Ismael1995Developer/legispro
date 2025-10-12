"use client";

import { motion } from "framer-motion";
import { useRef } from "react";
import ExperienceCalculator from "@/components/ExperienceCalculator";
import { LAWYER_CONFIG } from "@/config/lawyer";

export default function StatsSection() {
  const ref = useRef(null);
  // const isInView = useInView(ref, { once: true, margin: '-100px' }); // Não utilizado

  const stats = [
    { label: "Atuação Ética e Transparente" },
    { label: "Atendimento Personalizado" },
    { label: "Compromisso com Resultados" },
    { label: "27 Estados Atendidos" },
    { label: "Totalmente Seguro" },
    { label: "24h Resposta Garantida" },
    { label: "100% Atendimento Digital" },
    { label: "LGPD Totalmente Seguro" },
  ];

  return (
    <section className="py-24 bg-primary text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          className="text-center mb-16 sm:mb-20"
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.h2
            className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.2,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            Números que Comprovam Nossa Excelência
          </motion.h2>

          <motion.div
            className="text-4xl sm:text-5xl md:text-6xl font-bold text-secondary mb-4"
            initial={{ opacity: 0, scale: 0.8 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{
              duration: 0.8,
              delay: 0.3,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <ExperienceCalculator
              foundingDate={LAWYER_CONFIG.foundingDate}
              variant="text"
              showPlus={true}
              className="text-inherit"
            />{" "}
            anos
          </motion.div>

          <motion.p
            className="text-base sm:text-lg md:text-xl text-neutral-light"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.5,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            Resultados reais para clientes reais
          </motion.p>
        </motion.div>

        <div
          ref={ref}
          className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 lg:gap-12"
        >
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              className="text-center bg-white/10 backdrop-blur-sm rounded-xl p-6"
              initial={{ opacity: 0, y: 50, scale: 0.8 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.6,
                delay: 0.6 + index * 0.1,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
              whileHover={{
                scale: 1.05,
                transition: { duration: 0.2 },
              }}
            >
              <motion.div
                className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-2 sm:mb-3 drop-shadow-lg"
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                transition={{
                  duration: 0.8,
                  delay: 0.8 + index * 0.1,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                ✓
              </motion.div>
              <motion.div
                className="text-sm sm:text-base md:text-lg text-white/90 font-semibold drop-shadow-md"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                transition={{
                  duration: 0.6,
                  delay: 1.2 + index * 0.1,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                {stat.label}
              </motion.div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
