"use client";

import { motion } from "framer-motion";
import ExperienceDisplay from "../ExperienceDisplay";

export default function AboutSection() {
  return (
    <section className="py-24 bg-neutral-cream">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <motion.h2
              className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6 sm:mb-8"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: 0.2,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              Sobre a Dra. Karine Paulino
            </motion.h2>
            <motion.p
              className="text-lg sm:text-xl text-gray-800 mb-6 sm:mb-8 leading-relaxed"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: 0.4,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              Com mais de{" "}
              <ExperienceDisplay
                variant="inline"
                key="experience"
                showLabel={false}
              />{" "}
              anos de experiência na advocacia, a sócia Karine Paulino é atuante
              na área de Direito do Trabalho, formada pela Faculdade da Serra
              Gaúcha (FSG). Possui vasta experiência na condução de reclamações
              trabalhistas, elaboração de defesas e acordos extrajudiciais, bem
              como na assessoria preventiva a empresas e trabalhadores, sempre
              com foco na aplicação prática da legislação e na busca por
              soluções eficazes e humanizadas. O escritório conta ainda com
              profissionais especializados em Direito Cível, Previdenciário e de
              Família, garantindo uma atuação abrangente e integrada em diversas
              áreas do Direito.
            </motion.p>
            <motion.p
              className="text-lg sm:text-xl text-gray-800 mb-8 sm:mb-10 leading-relaxed"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: 0.6,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              Nossa missão é garantir que seus direitos sejam respeitados e que
              você receba a justiça que merece. Oferecemos atendimento
              personalizado e acompanhamento completo do seu caso.
            </motion.p>
            <motion.div
              className="flex flex-col sm:flex-row gap-4 sm:gap-6"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: 0.8,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <a
                  href="/quem-somos"
                  className="bg-primary text-white px-6 sm:px-8 py-4 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center text-base sm:text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 min-h-[48px] flex items-center justify-center"
                  aria-label="Conhecer a história da Dra. Karine Paulino"
                >
                  Conheça Nossa História
                </a>
              </motion.div>
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <a
                  href="/agendamento"
                  className="border-2 border-primary text-primary px-6 sm:px-8 py-4 rounded-lg font-bold hover:bg-primary hover:text-white transition-all duration-200 text-center text-base sm:text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 min-h-[48px] flex items-center justify-center"
                  aria-label="Agendar consulta jurídica"
                >
                  Agendar Consulta
                </a>
              </motion.div>
            </motion.div>
          </motion.div>
          <motion.div
            className="relative mt-12 lg:mt-0"
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{
              duration: 0.8,
              delay: 0.4,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <motion.div
              className="relative"
              initial={{ scale: 0.8, rotate: -5 }}
              whileInView={{ scale: 1, rotate: 0 }}
              transition={{
                duration: 0.8,
                delay: 0.6,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <video
                src="/videos/advogadakarineacumodetarefas.mp4"
                controls
                className="w-full h-auto rounded-2xl shadow-2xl scroll-container"
                poster="/images/hero.webp"
                preload="metadata"
                aria-label="Vídeo da Dra. Karine Paulino explicando sobre atendimento jurídico"
                title="Dra. Karine Paulino - Atendimento Jurídico"
              >
                <track
                  kind="captions"
                  src="/videos/legendas-advogada.vtt"
                  srcLang="pt-BR"
                  label="Legendas em Português"
                  default
                />
                Seu navegador não suporta o elemento de vídeo.
              </video>
            </motion.div>
            <motion.div
              className="absolute -bottom-6 -right-6 sm:-bottom-8 sm:-right-8 bg-primary text-white p-6 sm:p-8 rounded-2xl shadow-2xl"
              initial={{ opacity: 0, scale: 0, rotate: 10 }}
              whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{
                duration: 0.6,
                delay: 1,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
              whileHover={{ scale: 1.1, rotate: 2 }}
            >
              <ExperienceDisplay variant="about-home" />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
