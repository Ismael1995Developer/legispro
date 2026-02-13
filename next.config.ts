import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import path from "path";

const nextConfig: NextConfig = {
  // Configuração base
  reactStrictMode: true,

  // (gera .next/standalone)
  output: "standalone",

  // Evita o Next escolher o root errado quando há múltiplos lockfiles
  outputFileTracingRoot: path.join(__dirname),

  // Otimizações de performance
  compress: true,
  poweredByHeader: false,

  // Configurações de build
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Experimental (mantido)
  experimental: {
    optimizePackageImports: [
      "framer-motion",
      "lucide-react",
      "@radix-ui/react-icons",
      "@heroicons/react",
      "recharts",
    ],
    staleTimes: {
      dynamic: 0,
      static: 180,
    },
    // Nota: optimizeCss requer critters, que não está instalado
    // O Next.js já otimiza CSS automaticamente
  },

  // Otimizações de JS
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error", "warn"],
          }
        : false,
  },

  // Configurações de imagens
  images: {
    formats: ["image/webp", "image/avif"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },

  // Redirects
  async redirects() {
    return [
      {
        source: "/blog/direitos-fundamentais-cidadao.html",
        destination: "/blog/direitos-fundamentais-cidadao",
        permanent: true,
      },
      {
        source: "/blog/defesa-criminal-processo.html",
        destination: "/blog/defesa-criminal-processo",
        permanent: true,
      },
      {
        source: "/blog/:slug*.html",
        destination: "/blog/:slug*",
        permanent: true,
      },
      {
        source: "/entenda-seus-direitos",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/servicosgeral/direito-civil",
        destination: "/servicos/civel",
        permanent: true,
      },
      {
        source: "/servicosgeral/:path*",
        destination: "/servicos",
        permanent: true,
      },
      {
        source: "/advogado-familiarista-caxias-do-sul",
        destination: "/servicos/familia",
        permanent: true,
      },
      {
        source: "/como-surgiu-a-lei-maria-da-penha",
        destination: "/blog/lei-maria-da-penha",
        permanent: true,
      },
      {
        source: "/adultizacao-digital",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/acordos-extrajudiciais",
        destination: "/servicos",
        permanent: true,
      },
      {
        source: "/ganhar-dinheiro-com-blog-juridico",
        destination: "/blog",
        permanent: true,
      },
    ];
  },

  // Headers
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          {
            key: "Referrer-Policy",
            value: "origin-when-cross-origin",
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache para recursos estáticos do Next.js (JS chunks, CSS)
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache para imagens otimizadas do Next.js
      {
        source: "/_next/image/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache para vídeos
      {
        source: "/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache para ícones
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      // Cache para CSS estático (accessibility.css, etc.)
      {
        source: "/css/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },

  // Webpack
  webpack: (config, { isServer, dev }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };
    }

    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        // Evita erros EINVAL no Windows ao escanear arquivos especiais do disco.
        ignored:
          /(^|[\\/])(DumpStack\.log\.tmp|hiberfil\.sys|pagefile\.sys|swapfile\.sys|System Volume Information)([\\/]|$)/,
      };
    }

    if (!dev) {
      config.optimization.usedExports = true;
      config.optimization.sideEffects = false;
    }

    return config;
  },

  // MDX
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
};

const withMDX = createMDX({
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
    providerImportSource: "@mdx-js/react",
  },
});

export default withMDX(nextConfig);
