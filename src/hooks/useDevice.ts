import { useState, useEffect } from "react";

export interface DeviceInfo {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  screenWidth: number;
  screenHeight: number;
}

export function useDevice(): DeviceInfo {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo>({
    isMobile: false,
    isTablet: false,
    isDesktop: true,
    isTouch: false,
    screenWidth: 0,
    screenHeight: 0,
  });

  useEffect(() => {
    let rafId: number | null = null;
    let lastWidth = 0;
    let lastHeight = 0;

    const updateDeviceInfo = () => {
      // Cancelar RAF anterior se ainda estiver pendente
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }

      // Throttle agressivo: só atualizar a cada 300ms
      const now = Date.now();
      const lastCall = (
        updateDeviceInfo as typeof updateDeviceInfo & { lastCall?: number }
      ).lastCall;
      if (lastCall && now - lastCall < 300) {
        return;
      }
      (
        updateDeviceInfo as typeof updateDeviceInfo & { lastCall: number }
      ).lastCall = now;

      // CRÍTICO: Ler valores ANTES do RAF para evitar forced reflows
      // Todas as leituras geométricas devem ser feitas fora do RAF
      const width = window.innerWidth;
      const height = window.innerHeight;

      // Usar RAF apenas para atualizar estado (escrita)
      rafId = requestAnimationFrame(() => {
        // Só atualizar estado se o valor mudou significativamente (reduz re-renders)
        // Aumentado threshold para 100px para reduzir atualizações
        if (
          Math.abs(width - lastWidth) > 100 ||
          Math.abs(height - lastHeight) > 100
        ) {
          setDeviceInfo({
            isMobile: width < 768,
            isTablet: width >= 768 && width < 1024,
            isDesktop: width >= 1024,
            isTouch: "ontouchstart" in window || navigator.maxTouchPoints > 0,
            screenWidth: width,
            screenHeight: height,
          });
          lastWidth = width;
          lastHeight = height;
        }
      });
    };

    // Atualizar na montagem (sem RAF para primeira renderização)
    const width = window.innerWidth;
    const height = window.innerHeight;
    setDeviceInfo({
      isMobile: width < 768,
      isTablet: width >= 768 && width < 1024,
      isDesktop: width >= 1024,
      isTouch: "ontouchstart" in window || navigator.maxTouchPoints > 0,
      screenWidth: width,
      screenHeight: height,
    });
    lastWidth = width;
    lastHeight = height;

    // Atualizar no resize com debounce via RAF
    window.addEventListener("resize", updateDeviceInfo, { passive: true });

    return () => {
      window.removeEventListener("resize", updateDeviceInfo);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return deviceInfo;
}

// Hook para breakpoints específicos
export function useBreakpoint(
  breakpoint: "sm" | "md" | "lg" | "xl" | "2xl",
): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const breakpoints = {
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      "2xl": 1536,
    };

    const mediaQuery = window.matchMedia(
      `(min-width: ${breakpoints[breakpoint]}px)`,
    );

    const updateMatches = (e: MediaQueryListEvent) => {
      setMatches(e.matches);
    };

    setMatches(mediaQuery.matches);
    mediaQuery.addEventListener("change", updateMatches);

    return () => {
      mediaQuery.removeEventListener("change", updateMatches);
    };
  }, [breakpoint]);

  return matches;
}
