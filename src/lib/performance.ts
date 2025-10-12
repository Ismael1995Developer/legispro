/**
 * Utilitários de performance e otimização
 */

// Debounce function para otimizar eventos
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// Throttle function para limitar execuções
export function throttle<T extends (...args: unknown[]) => unknown>(
  func: T,
  limit: number,
): (...args: Parameters<T>) => void {
  let inThrottle: boolean;

  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

// Lazy load de componentes pesados
export const lazyLoad = async (
  importFn: () => Promise<{ default: React.ComponentType<unknown> }>,
) => {
  const loadedModule = await importFn();
  return loadedModule.default;
};

// Preload de recursos críticos
export const preloadResource = (href: string, as: string) => {
  if (typeof window === "undefined") return;

  const link = document.createElement("link");
  link.rel = "preload";
  link.href = href;
  link.as = as;

  if (as === "font") {
    link.crossOrigin = "anonymous";
  }

  document.head.appendChild(link);
};

// Prefetch de páginas
export const prefetchPage = (href: string) => {
  if (typeof window === "undefined") return;

  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.appendChild(link);
};

// Intersection Observer para lazy loading
export const createIntersectionObserver = (
  callback: IntersectionObserverCallback,
  options?: IntersectionObserverInit,
) => {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
    return null;
  }

  return new IntersectionObserver(callback, {
    rootMargin: "50px",
    threshold: 0.01,
    ...options,
  });
};

// Verificar se está em viewport
export const isInViewport = (element: Element): boolean => {
  const rect = element.getBoundingClientRect();
  return (
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <=
      (window.innerHeight || document.documentElement.clientHeight) &&
    rect.right <= (window.innerWidth || document.documentElement.clientWidth)
  );
};

// Web Vitals helpers
export const reportWebVitals = (metric: {
  id: string;
  name: string;
  value: number;
  label: string;
}) => {
  if (process.env.NODE_ENV !== "production") {
    // Em desenvolvimento, apenas log no console
    console.log(metric);
    return;
  }

  // Em produção, enviar para analytics
  if (window.gtag) {
    window.gtag("event", metric.name, {
      value: Math.round(
        metric.name === "CLS" ? metric.value * 1000 : metric.value,
      ),
      event_label: metric.id,
      non_interaction: true,
    });
  }
};

// Limpar cache do browser programaticamente (para debugging)
export const clearBrowserCache = () => {
  if (typeof window === "undefined") return;

  // Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => registration.unregister());
    });
  }

  // Cache Storage
  if ("caches" in window) {
    caches.keys().then((names) => {
      names.forEach((name) => caches.delete(name));
    });
  }

  // Local Storage
  localStorage.clear();
  sessionStorage.clear();
};

// Verificar performance do device
export const getDevicePerformance = (): "high" | "medium" | "low" => {
  if (typeof window === "undefined") return "high";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = navigator as any;
  const connection =
    nav.connection || nav.mozConnection || nav.webkitConnection;

  if (connection) {
    const effectiveType = connection.effectiveType;
    if (effectiveType === "4g") return "high";
    if (effectiveType === "3g") return "medium";
    return "low";
  }

  // Fallback: verificar device memory
  const memory = nav.deviceMemory;
  if (memory) {
    if (memory >= 8) return "high";
    if (memory >= 4) return "medium";
    return "low";
  }

  return "high";
};

// Reduce motion para acessibilidade
export const shouldReduceMotion = (): boolean => {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

// Optimistic UI update helper
export const optimisticUpdate = <T>(
  currentData: T,
  updateFn: (data: T) => T,
  onRevert?: () => void,
): T => {
  try {
    return updateFn(currentData);
  } catch {
    onRevert?.();
    return currentData;
  }
};
