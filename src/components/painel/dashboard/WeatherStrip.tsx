"use client";

import { useEffect, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { WeatherIcon, WeatherSnapshot } from "@/lib/dashboard/weather";
import { WEATHER_REFRESH_MS } from "@/lib/browser/permissions";

const ICONS: Record<WeatherIcon, LucideIcon> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

type Status = "idle" | "loading" | "ready" | "off";

/**
 * Faixa compacta no meio da saudação. Só lê a localização depois que o
 * navegador já liberou; o pedido fica no primeiro acesso do painel.
 */
export default function WeatherStrip() {
  const [status, setStatus] = useState<Status>("idle");
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) return;
    let active = true;

    const load = (fresh = false) => {
      setStatus((current) => (current === "ready" ? current : "loading"));
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const params = new URLSearchParams({
            lat: String(position.coords.latitude),
            lon: String(position.coords.longitude),
          });
          fetch(`/api/painel/dashboard/clima?${params}`)
            .then((response) => (response.ok ? response.json() : null))
            .then((data: WeatherSnapshot | null) => {
              if (!active) return;
              if (!data || typeof data.temperature !== "number") {
                setStatus("off");
                return;
              }
              setWeather(data);
              setStatus("ready");
            })
            .catch(() => {
              if (active) setStatus("off");
            });
        },
        () => {
          if (active) setStatus("idle");
        },
        {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: fresh ? 0 : WEATHER_REFRESH_MS,
        },
      );
    };

    const startIfGranted = (fresh = false) => {
      const permissions = navigator.permissions;
      if (!permissions?.query) return;
      permissions
        .query({ name: "geolocation" })
        .then((result) => {
          if (!active || result.state !== "granted") return;
          load(fresh);
        })
        .catch(() => {});
    };

    startIfGranted();
    const onGranted = () => load(true);
    window.addEventListener("legispro-location-granted", onGranted);
    const timer = window.setInterval(
      () => startIfGranted(true),
      WEATHER_REFRESH_MS,
    );
    return () => {
      active = false;
      window.removeEventListener("legispro-location-granted", onGranted);
      window.clearInterval(timer);
    };
  }, []);

  if (status === "off" || status === "idle" || !weather) {
    if (status !== "loading") return null;
    return (
      <p className="text-xs text-white/70">Buscando o clima perto de você…</p>
    );
  }

  const Current = ICONS[weather.icon] ?? Cloud;
  const details = [
    weather.place,
    weather.rain !== null ? `Chuva ${weather.rain}%` : "",
    `Sensação ${weather.apparent}°`,
    `Vento ${weather.wind} km/h`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="max-w-md text-center leading-tight"
      aria-label="Previsão do tempo"
    >
      <p className="flex items-center justify-center gap-2">
        <Current className="h-5 w-5 text-[#C9A227]" aria-hidden />
        <span className="text-2xl font-semibold">{weather.temperature}°</span>
        <span className="text-sm text-white/80">{weather.condition}</span>
      </p>
      <p className="mt-0.5 text-xs text-white/70">{details}</p>
      {weather.days.length > 0 ? (
        <p className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-xs text-white/80">
          {weather.days.map((day) => {
            const Icon = ICONS[day.icon] ?? Cloud;
            return (
              <span key={day.label} className="inline-flex items-center gap-1">
                <span>{day.label}</span>
                <Icon className="h-3.5 w-3.5 text-[#C9A227]" aria-hidden />
                <span>{day.temperature}°</span>
              </span>
            );
          })}
        </p>
      ) : null}
    </div>
  );
}
