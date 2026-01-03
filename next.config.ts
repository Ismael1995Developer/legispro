import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
  // Configuração otimizada para Vercel
  reactStrictMode: true,

  // Otimizações de performance
  compress: true,
  poweredByHeader: false,

  // Configurações de build otimizadas
  output: "standalone", // Para Docker
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Experimental features para melhor performance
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
  },

  // Otimizações de JavaScript
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error", "warn"],
          }
        : false,
  },

  // Configurações de imagem otimizadas para Vercel
  images: {
    formats: ["image/webp", "image/avif"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000, // 1 ano
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },

  // Redirects para URLs antigas e correções de SEO
  async redirects() {
    return [
      // Redirect de URLs com .html para versões sem .html
      {
        source: "/blog/direitos-fundamentais-cidadao.html",
        destination: "/blog/direitos-fundamentais-cidadao",
        permanent: true, // 301 redirect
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
      // Redirect de URLs antigas para páginas corretas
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
      // URLs de blog/marketing que não existem - redirecionar para blog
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

  // Headers de segurança e cache
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "origin-when-cross-origin" },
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
    ];
  },

  // Configurações de webpack
  webpack: (config, { isServer, dev }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };
    }

    // Ignorar dependências opcionais do gray-matter
    config.resolve.alias = {
      ...config.resolve.alias,
      toml: false,
    };

    // Otimizações para produção
    if (!dev) {
      config.optimization.usedExports = true;
      config.optimization.sideEffects = false;

      // Otimizar CSS - extrair CSS crítico
      config.optimization.splitChunks = {
        ...config.optimization.splitChunks,
        cacheGroups: {
          ...config.optimization.splitChunks?.cacheGroups,
          styles: {
            name: "styles",
            test: /\.(css|scss|sass)$/,
            chunks: "all",
            enforce: true,
            priority: 20,
          },
        },
      };
    }

    return config;
  },

  // Configuração do MDX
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
