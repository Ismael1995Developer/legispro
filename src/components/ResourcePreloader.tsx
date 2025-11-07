"use client";

import { useEffect } from "react";

export default function ResourcePreloader() {
  useEffect(() => {
    const loadAccessibilityStyles = () => {
      const href = "/css/accessibility.css";
      if (document.querySelector(`link[data-async-style="${href}"]`)) {
        return;
      }

      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "style";
      link.href = href;
      link.setAttribute("data-async-style", href);
      link.onload = () => {
        link.rel = "stylesheet";
      };

      document.head.appendChild(link);
    };

    // Preload da imagem LCP (mais crítica)
    const lcpImage = document.createElement("link");
    lcpImage.rel = "preload";
    lcpImage.as = "image";
    lcpImage.href = "/images/foto-karine-home-page.webp";
    lcpImage.crossOrigin = "anonymous";
    lcpImage.fetchPriority = "high";
    document.head.appendChild(lcpImage);

    // Preload de outras imagens críticas
    const criticalImages = [
      "/images/logo-tranparente-e-circular.webp",
      "/icons/Direito-Penal.webp",
      "/icons/Direito-previdenciario.webp",
      "/icons/Direito-empresarial.webp",
      "/icons/Direito-trabalhista.webp",
    ];

    criticalImages.forEach((src) => {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = src;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    });

    // Preload de CSS crítico será feito automaticamente pelo Next.js
    // Removido preload manual de CSS para evitar erros 404

    // Converter preload de fontes para stylesheet
    const fontPreload = document.querySelector(
      'link[rel="preload"][as="style"]',
    ) as HTMLLinkElement;
    if (fontPreload) {
      fontPreload.onload = function () {
        (this as HTMLLinkElement).rel = "stylesheet";
      };
    }

    // Preload de JavaScript crítico será feito automaticamente pelo Next.js
    // Removido preload manual de JS para evitar erros 404

    // Preload de fontes locais críticas
    const criticalFonts = [
      "/fonts/Lato-Regular_8_11zon.woff2",
      "/fonts/Lato-Bold_3_11zon.woff2",
      "/fonts/Lora-Regular.woff2",
      "/fonts/Nunito-Bold_3_11zon.woff2",
    ];

    criticalFonts.forEach((href) => {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "font";
      link.href = href;
      link.crossOrigin = "anonymous";
      link.type = "font/woff2";
      document.head.appendChild(link);
    });

    // Preload de recursos não críticos após carregamento da página
    const preloadNonCritical = () => {
      const nonCriticalImages = [
        "/icons/Guarda-compartilhada-paga-pensão.webp",
        "/icons/Regulamentação de Visitas.webp",
        "/icons/Divórcio Consensual.webp",
        "/icons/Cobrança e divida.webp",
        "/icons/Indenização-por-Danos-Morais-e-Materiais.webp",
      ];

      nonCriticalImages.forEach((src) => {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = src;
        link.crossOrigin = "anonymous";
        document.head.appendChild(link);
      });
    };

    // Preload de recursos não críticos após 2 segundos
    setTimeout(preloadNonCritical, 2000);

    loadAccessibilityStyles();
  }, []);

  return null;
}
