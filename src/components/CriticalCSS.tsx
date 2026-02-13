export default function CriticalCSS() {
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `
        /* CSS Crítico para Above the Fold */
        .font-sans {
          font-family: 'Lato', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        }
        
        .antialiased {
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        
        /* Otimizações de renderização */
        .hero-section {
          will-change: transform;
          transform: translateZ(0);
        }
        
        /* Preload de fontes locais críticas */
        @font-face {
          font-family: 'Lato';
          font-style: normal;
          font-weight: 400;
          font-display: swap;
          src: url('/fonts/Lato-Regular_8_11zon.woff2') format('woff2');
        }
        
        @font-face {
          font-family: 'Lato';
          font-style: normal;
          font-weight: 700;
          font-display: swap;
          src: url('/fonts/Lato-Bold_3_11zon.woff2') format('woff2');
        }
        
        /* Fonte Nunito-Light - Usada no Hero (elemento LCP) */
        @font-face {
          font-family: 'Nunito';
          font-style: normal;
          font-weight: 300;
          font-display: swap;
          src: url('/fonts/Nunito-Light_10_11zon.woff2') format('woff2');
        }
        
        /* Otimizações de performance */
        * {
          box-sizing: border-box;
        }
        
        html {
          scroll-behavior: smooth;
        }
        
        body {
          margin: 0;
          padding: 0;
          line-height: 1.6;
          color: #333;
          background-color: #fff;
        }
        
        /* Preload de imagens críticas */
        .hero-section {
          background-image: url('/images/foto-karine-home-page.webp');
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }
        
        /* Otimizações de layout */
        .container {
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 1rem;
        }
        
        /* Estilos críticos do Hero (elemento LCP) - Inline para reduzir render-blocking */
        /* Garantir que o Hero seja renderizado rapidamente */
        section[style*="background-color: #8B0000"],
        section[style*="background-color: #8b0000"] {
          background-color: #8B0000 !important;
          color: #ffffff !important;
        }
        
        /* Estilos críticos de texto do Hero */
        .text-white {
          color: #ffffff !important;
          text-shadow: 0 2px 4px rgba(0, 0, 0, 1) !important;
        }
        
        /* Garantir que fontes do Hero estejam disponíveis */
        h1, h2, h3 {
          font-family: 'Nunito', 'Lato', system-ui, sans-serif;
        }
        
        /* Animações otimizadas */
        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `,
      }}
    />
  );
}
