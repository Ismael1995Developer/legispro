import Image from 'next/image';
import ExperienceDisplay from '@/components/ExperienceDisplay';
import ExperienceCalculator from '@/components/ExperienceCalculator';
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from '@/components/ui/buttons';

export default function AboutSection() {
  return (
    <section className='py-20'>
      <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
        <div className='grid grid-cols-1 lg:grid-cols-2 gap-12 items-center'>
          <div>
            <h2 className='text-3xl md:text-4xl font-bold text-gray-900 mb-6'>
              Dra. Karine Paulino
            </h2>
            <p className='text-lg text-gray-600 mb-6'>
              Com mais de{' '}
              <ExperienceCalculator
                foundingDate='2021-09-01'
                variant='inline'
                showPlus={true}
                className='font-semibold text-primary'
              />{' '}
              anos de experiência na advocacia, a Dra. Karine Paulino é atuante
              em Direito do Trabalho, Família e Criminal. Formada pela
              Universidade da FSG (Centro Universitário da Serra Gaúcha), possui
              vasta experiência em casos complexos e sempre busca a melhor
              solução para seus clientes.
            </p>
            <p className='text-lg text-gray-600 mb-6'>
              Sua trajetória profissional é marcada pelo compromisso com a
              excelência e pela dedicação em garantir que os direitos dos seus
              clientes sejam respeitados e protegidos. A Dra. Karine acredita
              que cada caso é único e merece atenção personalizada e estratégias
              jurídicas específicas.
            </p>
            <div className='grid grid-cols-2 gap-6 mb-8'>
              <div className='text-center'>
                <ExperienceDisplay variant='about' />
              </div>
              <div className='text-center'>
                <div className='text-3xl font-bold text-primary mb-2'>58+</div>
                <div className='text-sm text-gray-600'>Casos Resolvidos</div>
              </div>
              <div className='text-center'>
                <div className='text-3xl font-bold text-primary mb-2'>98%</div>
                <div className='text-sm text-gray-600'>Taxa de Sucesso</div>
              </div>
              <div className='text-center'>
                <div className='text-3xl font-bold text-primary mb-2'>24h</div>
                <div className='text-sm text-gray-600'>Resposta Garantida</div>
              </div>
            </div>

            {/* Call-to-Action Buttons */}
            <div className='flex flex-col sm:flex-row gap-4 justify-center sm:justify-start'>
              <AgendarConsultaButton variant='primary' />
              <NossosServicosButton variant='outline' />
            </div>
          </div>
          <div className='relative'>
            <Image
              src='/images/foto-karine-home-page.webp'
              alt='Dra. Karine Paulino - Advogada'
              width={500}
              height={600}
              className='w-full h-auto rounded-2xl shadow-xl'
            />
            <div className='absolute -bottom-6 -right-6 bg-primary text-white p-6 rounded-xl shadow-lg'>
              <div className='text-2xl font-bold'>OAB/RS</div>
              <div className='text-sm'>137.760</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
