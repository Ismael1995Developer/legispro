import { AgendarConsultaButton, WhatsAppButton } from '@/components/ui/buttons';

export default function CTASection() {
  return (
    <section className='py-20 bg-gradient-to-r from-primary-dark to-primary text-white'>
      <div className='max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center'>
        <h2 className='text-3xl md:text-4xl font-bold mb-6'>
          Pronto para Conhecer Nossa Equipe?
        </h2>
        <p className='text-xl text-neutral-light mb-8'>
          Agende sua consulta e descubra como podemos ajudá-lo a resolver sua
          questão jurídica.
        </p>
        <div className='flex flex-col sm:flex-row gap-4 justify-center'>
          <AgendarConsultaButton variant='primary' />
          <WhatsAppButton variant='primary' />
        </div>
      </div>
    </section>
  );
}
