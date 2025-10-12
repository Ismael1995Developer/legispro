/**
 * Configurações de cache otimizadas para Next.js
 */

// Tempos de revalidação em segundos
export const CACHE_TIMES = {
  STATIC: 31536000, // 1 ano para assets estáticos
  IMAGES: 31536000, // 1 ano para imagens
  FONTS: 31536000, // 1 ano para fontes

  // Páginas
  HOME: 3600, // 1 hora
  BLOG_LIST: 3600, // 1 hora
  BLOG_POST: 21600, // 6 horas
  SERVICES: 86400, // 24 horas
  ABOUT: 86400, // 24 horas
  CONTACT: 86400, // 24 horas
  POLICIES: 604800, // 7 dias

  // APIs
  API_DEFAULT: 300, // 5 minutos
  API_LAWYERS: 3600, // 1 hora
} as const;

// Headers de cache otimizados
export const getCacheHeaders = (
  maxAge: number,
  staleWhileRevalidate = true,
) => {
  const swr = staleWhileRevalidate
    ? `, stale-while-revalidate=${maxAge * 2}`
    : "";

  return {
    "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}${swr}`,
    "CDN-Cache-Control": `public, max-age=${maxAge}`,
    "Vercel-CDN-Cache-Control": `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 10}`,
  };
};

// Headers para assets estáticos (imutáveis)
export const IMMUTABLE_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "CDN-Cache-Control": "public, max-age=31536000, immutable",
};

// Fetch com cache otimizado
export const fetchWithCache = async (
  url: string,
  options?: RequestInit & { revalidate?: number },
) => {
  const revalidate = options?.revalidate ?? CACHE_TIMES.API_DEFAULT;

  return fetch(url, {
    ...options,
    next: {
      revalidate,
      tags: options?.next?.tags || [],
    },
  });
};

// Cache keys para revalidação on-demand
export const CACHE_TAGS = {
  BLOG_POSTS: "blog-posts",
  SERVICES: "services",
  LAWYERS: "lawyers",
  TESTIMONIALS: "testimonials",
} as const;
