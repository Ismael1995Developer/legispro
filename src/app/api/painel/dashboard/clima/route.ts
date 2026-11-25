import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  buildWeatherSnapshot,
  formatPlace,
  roundCoord,
  type MeteoPayload,
} from "@/lib/dashboard/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  lat: z.coerce.number().gte(-90).lte(90),
  lon: z.coerce.number().gte(-180).lte(180),
});

/**
 * GET /api/painel/dashboard/clima?lat=&lon=
 * Open-Meteo, sem chave. A coordenada vem do navegador do usuário.
 */
export async function GET(req: NextRequest) {
  try {
    await requireTenantPermission("dashboard", "VIEW");
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = querySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Local inválido." }, { status: 400 });
    }
    const lat = roundCoord(parsed.data.lat);
    const lon = roundCoord(parsed.data.lon);
    const [meteo, place] = await Promise.all([
      fetchMeteo(lat, lon),
      fetchPlace(lat, lon),
    ]);
    const snapshot = meteo ? buildWeatherSnapshot(meteo, place) : null;
    if (!snapshot) {
      return NextResponse.json(
        { error: "Clima indisponível." },
        { status: 502 },
      );
    }
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "private, max-age=1800" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

async function fetchMeteo(
  lat: number,
  lon: number,
): Promise<MeteoPayload | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
  );
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,precipitation_probability_max",
  );
  url.searchParams.set("forecast_days", "5");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("wind_speed_unit", "kmh");
  return readJson<MeteoPayload>(url);
}

async function fetchPlace(lat: number, lon: number): Promise<string> {
  const url = new URL(
    "https://api.bigdatacloud.net/data/reverse-geocode-client",
  );
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("localityLanguage", "pt");
  const data = await readJson<{
    city?: string;
    locality?: string;
    principalSubdivisionCode?: string;
  }>(url);
  if (!data) return "";
  return formatPlace(
    data.city || data.locality || "",
    data.principalSubdivisionCode || "",
  );
}

async function readJson<T>(url: URL): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "LegisPro" },
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
