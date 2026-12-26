import { TESTIMONIALS, type Testimonial } from "./content";

/** Depoimentos reais. Sem nenhum cadastrado, a seção não existe na página. */
export function LandingTestimonials({
  items = TESTIMONIALS,
}: {
  items?: readonly Testimonial[];
}) {
  if (items.length === 0) return null;
  return (
    <section
      id="depoimentos"
      className="scroll-mt-4 bg-neutral-white px-4 py-16 sm:px-6 sm:py-24"
      aria-labelledby="depoimentos-titulo"
    >
      <div className="mx-auto w-full max-w-6xl">
        <h2
          id="depoimentos-titulo"
          className="land-reveal text-3xl font-semibold tracking-tight text-legis-ink sm:text-4xl"
        >
          Quem usa o LegisPro conta
        </h2>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={`${item.name}-${item.role}`}
              className="land-reveal rounded-2xl border border-neutral-light bg-legis-canvas p-6"
            >
              <figure>
                <blockquote className="text-base leading-relaxed text-legis-navy">
                  {item.quote}
                </blockquote>
                <figcaption className="mt-4 text-sm text-legis-muted">
                  <span className="block font-semibold text-legis-ink">
                    {item.name}
                  </span>
                  {item.role}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
