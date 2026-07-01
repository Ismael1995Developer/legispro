/**
 * Integração com o Google Agenda (Calendar) via REST (sem dependências).
 * OAuth2 "offline" (refresh token) + criação de eventos. Credenciais e token
 * ficam em `Setting`. Ativa quando o admin configura Client ID/Secret e conclui
 * o "Conectar".
 */

import { env } from "@/config/env";
import { getSettings, setSetting } from "./settings";
import jwt from "jsonwebtoken";

export const GOOGLE_KEYS = {
  clientId: "google_client_id",
  clientSecret: "google_client_secret",
  calendarId: "google_calendar_id",
  refreshToken: "google_refresh_token",
} as const;

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-here";
const GOOGLE_OAUTH_STATE_MAX_AGE = 60 * 10; // 10 minutos

interface GoogleOAuthState {
  purpose: "google_calendar_oauth";
  userId: number;
  role: string;
}

export interface GoogleCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string | null;
  location: string | null;
  htmlLink: string | null;
}

/** URI de callback (registrar no Google Cloud Console). */
export function redirectUri(): string {
  return `${env.SITE_URL.replace(/\/$/, "")}/api/painel/integracoes/google/callback`;
}

export interface GoogleStatus {
  configured: boolean; // client id/secret salvos
  connected: boolean; // refresh token presente
  calendarId: string;
}

export async function getGoogleStatus(): Promise<GoogleStatus> {
  const s = await getSettings([
    GOOGLE_KEYS.clientId,
    GOOGLE_KEYS.clientSecret,
    GOOGLE_KEYS.refreshToken,
    GOOGLE_KEYS.calendarId,
  ]);
  return {
    configured: Boolean(s[GOOGLE_KEYS.clientId] && s[GOOGLE_KEYS.clientSecret]),
    connected: Boolean(s[GOOGLE_KEYS.refreshToken]),
    calendarId: s[GOOGLE_KEYS.calendarId] || "primary",
  };
}

/** URL de consentimento do Google (com acesso offline p/ refresh token). */
export function signGoogleOAuthState(user: {
  id: number;
  role: string;
}): string {
  return jwt.sign(
    {
      purpose: "google_calendar_oauth",
      userId: user.id,
      role: user.role,
    } satisfies GoogleOAuthState,
    JWT_SECRET,
    { expiresIn: GOOGLE_OAUTH_STATE_MAX_AGE },
  );
}

export function verifyGoogleOAuthState(state: string | null): boolean {
  if (!state) return false;
  try {
    const payload = jwt.verify(state, JWT_SECRET) as Partial<GoogleOAuthState>;
    return (
      payload.purpose === "google_calendar_oauth" && payload.role === "ADMIN"
    );
  } catch {
    return false;
  }
}

export async function buildAuthUrl(state?: string): Promise<string | null> {
  const s = await getSettings([GOOGLE_KEYS.clientId]);
  const clientId = s[GOOGLE_KEYS.clientId];
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
  });
  if (state) params.set("state", state);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Troca o `code` por tokens e persiste o refresh token. */
export async function exchangeCode(code: string): Promise<boolean> {
  const s = await getSettings([GOOGLE_KEYS.clientId, GOOGLE_KEYS.clientSecret]);
  const clientId = s[GOOGLE_KEYS.clientId];
  const clientSecret = s[GOOGLE_KEYS.clientSecret];
  if (!clientId || !clientSecret) return false;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { refresh_token?: string };
  if (!data.refresh_token) return false;
  await setSetting(GOOGLE_KEYS.refreshToken, data.refresh_token);
  return true;
}

/** Obtém um access token novo a partir do refresh token salvo. */
async function getAccessToken(): Promise<string | null> {
  const s = await getSettings([
    GOOGLE_KEYS.clientId,
    GOOGLE_KEYS.clientSecret,
    GOOGLE_KEYS.refreshToken,
  ]);
  if (
    !s[GOOGLE_KEYS.clientId] ||
    !s[GOOGLE_KEYS.clientSecret] ||
    !s[GOOGLE_KEYS.refreshToken]
  ) {
    return null;
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: s[GOOGLE_KEYS.clientId],
      client_secret: s[GOOGLE_KEYS.clientSecret],
      refresh_token: s[GOOGLE_KEYS.refreshToken],
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
}

export async function getUpcomingGoogleEvents(): Promise<
  GoogleCalendarEvent[]
> {
  const accessToken = await getAccessToken();
  if (!accessToken) return [];

  const { calendarId } = await getGoogleStatus();
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin: new Date().toISOString(),
    maxResults: "100",
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events?${params}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) return [];

  const data = (await res.json()) as {
    items?: Array<{
      id?: string;
      summary?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      location?: string;
      htmlLink?: string;
    }>;
  };

  return (data.items ?? [])
    .map((event) => {
      const start = event.start?.dateTime ?? event.start?.date;
      if (!event.id || !start) return null;
      return {
        id: event.id,
        title: event.summary || "Evento sem título",
        start,
        end: event.end?.dateTime ?? event.end?.date ?? null,
        location: event.location ?? null,
        htmlLink: event.htmlLink ?? null,
      };
    })
    .filter((event): event is GoogleCalendarEvent => event !== null);
}

/**
 * Sincroniza os próximos prazos/audiências como eventos no Google Agenda.
 * Retorna quantos eventos foram criados. Lança em caso de não conectado.
 */
export async function syncAgendaToGoogle(): Promise<number> {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error("Google Agenda não conectado.");

  const { calendarId } = await getGoogleStatus();
  const { getAgenda } = await import("@/lib/agenda/repository");
  const items = await getAgenda();

  let created = 0;
  for (const it of items) {
    if (it.kind === "google_event") continue;

    const start = new Date(it.date);
    // Prazo = dia todo; audiência = 1h.
    const isAllDay = it.kind === "prazo";
    const event = isAllDay
      ? {
          summary: `[Prazo] ${it.title} — ${it.processNumber}`,
          start: { date: start.toISOString().slice(0, 10) },
          end: { date: start.toISOString().slice(0, 10) },
        }
      : {
          summary: `[Audiência] ${it.title} — ${it.processNumber}`,
          location: it.location ?? undefined,
          start: { dateTime: start.toISOString() },
          end: { dateTime: new Date(start.getTime() + 3600_000).toISOString() },
        };

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        calendarId,
      )}/events`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      },
    );
    if (res.ok) created++;
  }
  return created;
}
