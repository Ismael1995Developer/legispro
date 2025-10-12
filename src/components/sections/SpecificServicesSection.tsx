'use client';

import { motion } from 'framer-motion';
import Image from 'next/image';
import { specificServices } from '@/data/specificServices';

export default function SpecificServicesSection() {
  return (
    <section className='py-24 bg-white'>
      <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
        <motion.div
          className='text-center mb-16'
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: '-100px' }}
        >
          <motion.h2
            className='text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6'
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.2,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: '-100px' }}
          >
            ÁREAS DE ATUAÇÃO
          </motion.h2>
          <motion.p
            className='text-lg sm:text-xl text-gray-600 max-w-4xl mx-auto leading-relaxed mb-4'
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.4,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: '-100px' }}
          >
            Atuação jurídica responsável nas principais áreas do Direito:
            Família, Cível, Trabalhista, Previdenciário e Penal.
          </motion.p>
          <motion.p
            className='text-base text-gray-600 max-w-5xl mx-auto leading-relaxed'
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.6,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: '-100px' }}
          >
            Atendemos pessoas físicas e jurídicas em diferentes situações do dia
            a dia que exigem apoio jurídico seguro e eficaz. Conheça abaixo
            algumas das principais áreas de atuação da Dra. Karine Paulino e sua
            equipe de advogados parceiros, com ética, sigilo e total dedicação.
          </motion.p>
        </motion.div>

        <motion.div
          className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: '-100px' }}
        >
          {specificServices.map((service, index) => (
            <motion.div
              key={service.id}
              className='bg-white border border-gray-200 rounded-xl p-6 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 cursor-pointer'
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.6,
                delay: 1 + index * 0.1,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: '-100px' }}
              whileHover={{
                scale: 1.02,
                transition: { duration: 0.2 },
              }}
            >
              <div className='flex items-start mb-4'>
                <motion.div
                  className='w-12 h-12 mr-4 flex-shrink-0'
                  initial={{ scale: 0, rotate: -180 }}
                  whileInView={{ scale: 1, rotate: 0 }}
                  transition={{
                    duration: 0.6,
                    delay: 1.2 + index * 0.1,
                    ease: [0.25, 0.1, 0.25, 1],
                  }}
                  viewport={{ once: true, margin: '-100px' }}
                >
                  <Image
                    src={service.icon}
                    alt={service.title}
                    width={64}
                    height={64}
                    className='w-full h-full object-contain'
                  />
                </motion.div>
                <div className='flex-1'>
                  <motion.h3
                    className='text-lg font-bold text-primary-dark mb-2'
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: 1.4 + index * 0.1,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: '-100px' }}
                  >
                    {service.title}
                  </motion.h3>
                  <motion.p
                    className='text-sm text-gray-600 leading-relaxed'
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: 1.6 + index * 0.1,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: '-100px' }}
                  >
                    {service.description}
                  </motion.p>
                </div>
              </div>

              <motion.div
                className='mt-4'
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.5,
                  delay: 1.8 + index * 0.1,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: '-100px' }}
              >
                <a
                  href={service.href}
                  className='inline-flex items-center text-primary hover:text-primary-dark font-semibold text-sm underline hover:no-underline transition-colors duration-200'
                  aria-label={`Saiba mais sobre ${service.title}`}
                >
                  Saiba mais
                  <motion.svg
                    className='w-4 h-4 ml-1'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                    whileHover={{ x: 5 }}
                    transition={{ duration: 0.2 }}
                    aria-hidden='true'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth={2}
                      d='M9 5l7 7-7 7'
                    />
                  </motion.svg>
                </a>
              </motion.div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
