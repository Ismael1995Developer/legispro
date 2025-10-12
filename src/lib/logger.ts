/**
 * Sistema de logging otimizado para produção
 * Em produção, logs são desabilitados automaticamente pelo Next.js compiler
 */

type LogLevel = "info" | "warn" | "error" | "debug";

interface LogOptions {
  component?: string;
  action?: string;
  data?: unknown;
}

class Logger {
  private isDev = process.env.NODE_ENV === "development";

  private formatMessage(
    level: LogLevel,
    message: string,
    options?: LogOptions,
  ): string {
    const timestamp = new Date().toISOString();
    const component = options?.component ? `[${options.component}]` : "";
    const action = options?.action ? `{${options.action}}` : "";

    return `[${timestamp}] [${level.toUpperCase()}] ${component}${action} ${message}`;
  }

  info(message: string, options?: LogOptions): void {
    if (!this.isDev) return;
    console.info(
      this.formatMessage("info", message, options),
      options?.data || "",
    );
  }

  warn(message: string, options?: LogOptions): void {
    if (!this.isDev) return;
    console.warn(
      this.formatMessage("warn", message, options),
      options?.data || "",
    );
  }

  error(message: string, options?: LogOptions): void {
    // Erros sempre são logados, mesmo em produção
    console.error(
      this.formatMessage("error", message, options),
      options?.data || "",
    );
  }

  debug(message: string, options?: LogOptions): void {
    if (!this.isDev) return;
    console.debug(
      this.formatMessage("debug", message, options),
      options?.data || "",
    );
  }

  // Performance logging
  time(label: string): void {
    if (!this.isDev) return;
    console.time(label);
  }

  timeEnd(label: string): void {
    if (!this.isDev) return;
    console.timeEnd(label);
  }

  // Group logging
  group(label: string): void {
    if (!this.isDev) return;
    console.group(label);
  }

  groupEnd(): void {
    if (!this.isDev) return;
    console.groupEnd();
  }
}

export const logger = new Logger();

// Performance monitor
export const measurePerformance = (label: string, fn: () => void) => {
  if (process.env.NODE_ENV !== "development") {
    fn();
    return;
  }

  const start = performance.now();
  fn();
  const end = performance.now();
  logger.debug(`${label} took ${(end - start).toFixed(2)}ms`);
};

// Async performance monitor
export const measurePerformanceAsync = async <T>(
  label: string,
  fn: () => Promise<T>,
): Promise<T> => {
  if (process.env.NODE_ENV !== "development") {
    return await fn();
  }

  const start = performance.now();
  const result = await fn();
  const end = performance.now();
  logger.debug(`${label} took ${(end - start).toFixed(2)}ms`);
  return result;
};
