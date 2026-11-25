/**
 * Previsão do painel. A Open-Meteo devolve o tempo pela coordenada; a cidade
 * vem da geocodificação reversa. Sem dado, não inventa número.
 */

export type WeatherIcon =
  | "sun"
  | "cloud-sun"
  | "cloud"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "storm";

export interface WeatherDay {
  label: string;
  icon: WeatherIcon;
  temperature: number;
}

export interface WeatherSnapshot {
  place: string;
  temperature: number;
  apparent: number;
  humidity: number;
  wind: number;
  rain: number | null;
  condition: string;
  icon: WeatherIcon;
  days: WeatherDay[];
}

export interface MeteoPayload {
  timezone?: string;
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
    precipitation_probability_max?: Array<number | null>;
  };
}

export function describeWeather(code: number): {
  label: string;
  icon: WeatherIcon;
} {
  if (code === 0) return { label: "Céu limpo", icon: "sun" };
  if (code === 1) return { label: "Quase limpo", icon: "cloud-sun" };
  if (code === 2) return { label: "Parcialmente nublado", icon: "cloud-sun" };
  if (code === 3) return { label: "Nublado", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Neblina", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Garoa", icon: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "Chuva", icon: "rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "Neve", icon: "snow" };
  }
  if (code >= 95 && code <= 99) return { label: "Trovoada", icon: "storm" };
  return { label: "Tempo instável", icon: "cloud" };
}

/** "Caxias do Sul — RS". Sem cidade, devolve o que houver. */
export function formatPlace(city: string, regionCode: string): string {
  const name = city.trim();
  const uf = regionCode.replace(/^BR-/i, "").trim();
  if (name && uf) return `${name} — ${uf}`;
  return name || uf;
}

export function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildWeatherSnapshot(
  payload: MeteoPayload,
  place: string,
): WeatherSnapshot | null {
  const current = payload.current;
  if (
    !current ||
    !Number.isFinite(current.temperature_2m) ||
    !Number.isFinite(current.weather_code)
  ) {
    return null;
  }
  const described = describeWeather(current.weather_code as number);
  const timeZone = payload.timezone || "America/Sao_Paulo";
  const days = (payload.daily?.time ?? []).slice(0, 5).flatMap((iso, index) => {
    const max = payload.daily?.temperature_2m_max?.[index];
    const code = payload.daily?.weather_code?.[index];
    if (!Number.isFinite(max) || !Number.isFinite(code)) return [];
    return [
      {
        label: index === 0 ? "Hoje" : shortWeekday(iso, timeZone),
        icon: describeWeather(code as number).icon,
        temperature: Math.round(max as number),
      },
    ];
  });
  const rain = payload.daily?.precipitation_probability_max?.[0];
  return {
    place,
    temperature: Math.round(current.temperature_2m as number),
    apparent: Math.round(
      Number.isFinite(current.apparent_temperature)
        ? (current.apparent_temperature as number)
        : (current.temperature_2m as number),
    ),
    humidity: Math.round(
      Number.isFinite(current.relative_humidity_2m)
        ? (current.relative_humidity_2m as number)
        : 0,
    ),
    wind: Math.round(
      Number.isFinite(current.wind_speed_10m)
        ? (current.wind_speed_10m as number)
        : 0,
    ),
    rain: Number.isFinite(rain) ? Math.round(rain as number) : null,
    condition: described.label,
    icon: described.icon,
    days,
  };
}

function shortWeekday(isoDate: string, timeZone: string): string {
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    timeZone,
  })
    .format(new Date(`${isoDate}T12:00:00Z`))
    .replace(".", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
