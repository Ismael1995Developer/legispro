const BOT_STATE_KEY = "behavior-bot-state-v1";
const BOT_STATE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const BOT_SCORE_THRESHOLD = 4;

const BOT_UA_REGEX =
  /(bot|crawler|spider|headless|selenium|phantom|puppeteer|playwright|scrapy|python-requests|curl|wget)/i;

interface ClientBotState {
  score: number;
  suspected: boolean;
  reasons: string[];
  firstSeen: number;
  updatedAt: number;
  expiresAt: number;
  runtimeCheckedAt?: number;
}

function hasBrowserRuntime(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function createInitialState(now: number): ClientBotState {
  return {
    score: 0,
    suspected: false,
    reasons: [],
    firstSeen: now,
    updatedAt: now,
    expiresAt: now + BOT_STATE_TTL_MS,
  };
}

function pushReason(reasons: string[], reason: string): string[] {
  const normalized = reason.trim();
  if (!normalized || reasons.includes(normalized)) return reasons;
  return [...reasons.slice(-9), normalized];
}

function readState(now = Date.now()): ClientBotState {
  if (!hasBrowserRuntime()) return createInitialState(now);

  try {
    const raw = localStorage.getItem(BOT_STATE_KEY);
    if (!raw) return createInitialState(now);

    const parsed = JSON.parse(raw) as Partial<ClientBotState>;
    if (!parsed || typeof parsed !== "object") {
      return createInitialState(now);
    }

    const expiresAt =
      typeof parsed.expiresAt === "number" ? parsed.expiresAt : now - 1;
    if (expiresAt <= now) return createInitialState(now);

    return {
      score: typeof parsed.score === "number" ? parsed.score : 0,
      suspected: Boolean(parsed.suspected),
      reasons: Array.isArray(parsed.reasons)
        ? parsed.reasons.filter(
            (item): item is string => typeof item === "string",
          )
        : [],
      firstSeen: typeof parsed.firstSeen === "number" ? parsed.firstSeen : now,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : now,
      expiresAt,
      runtimeCheckedAt:
        typeof parsed.runtimeCheckedAt === "number"
          ? parsed.runtimeCheckedAt
          : undefined,
    };
  } catch {
    return createInitialState(now);
  }
}

function writeState(state: ClientBotState): void {
  if (!hasBrowserRuntime()) return;

  try {
    localStorage.setItem(BOT_STATE_KEY, JSON.stringify(state));
  } catch {
    // no-op
  }
}

export function registerClientBotSignal(reason: string, weight = 1): void {
  if (!hasBrowserRuntime()) return;

  const now = Date.now();
  const current = readState(now);
  const nextScore = current.score + Math.max(1, weight);

  writeState({
    ...current,
    score: nextScore,
    suspected: nextScore >= BOT_SCORE_THRESHOLD,
    reasons: pushReason(current.reasons, reason),
    updatedAt: now,
    expiresAt: now + BOT_STATE_TTL_MS,
  });
}

function evaluateRuntimeSignals(): void {
  if (!hasBrowserRuntime() || typeof navigator === "undefined") return;

  const now = Date.now();
  const state = readState(now);

  // Evitar reavaliações constantes em loops de render/evento.
  if (state.runtimeCheckedAt && now - state.runtimeCheckedAt < 30 * 1000) {
    return;
  }

  const userAgent = navigator.userAgent || "";
  if (BOT_UA_REGEX.test(userAgent)) {
    registerClientBotSignal("ua_bot_pattern", 4);
  }

  if (navigator.webdriver) {
    registerClientBotSignal("navigator_webdriver", 4);
  }

  if (!navigator.languages || navigator.languages.length === 0) {
    registerClientBotSignal("missing_languages", 1);
  }

  if (navigator.plugins && navigator.plugins.length === 0) {
    registerClientBotSignal("no_plugins", 1);
  }

  const browserWindow = window as Window & {
    _phantom?: unknown;
    callPhantom?: unknown;
    __nightmare?: unknown;
  };

  if (
    browserWindow._phantom ||
    browserWindow.callPhantom ||
    browserWindow.__nightmare
  ) {
    registerClientBotSignal("headless_window_signature", 3);
  }

  const updated = readState(now);
  writeState({
    ...updated,
    runtimeCheckedAt: now,
    updatedAt: now,
    expiresAt: now + BOT_STATE_TTL_MS,
  });
}

export function registerClientPageMetrics(input: {
  timeOnPage: number;
  clicks: number;
  scrollDepth: number;
}): void {
  if (input.timeOnPage <= 1 && input.clicks >= 8) {
    registerClientBotSignal("high_clicks_low_time", 3);
  }

  if (input.clicks > 120) {
    registerClientBotSignal("abnormal_click_volume", 4);
  }

  if (input.timeOnPage <= 1 && input.scrollDepth >= 95) {
    registerClientBotSignal("instant_full_scroll", 2);
  }
}

export function shouldIgnoreTrackingSession(): boolean {
  evaluateRuntimeSignals();
  return readState().suspected;
}
