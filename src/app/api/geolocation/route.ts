import { NextRequest, NextResponse } from "next/server";

interface GeoLocationResponse {
  city: string;
  state: string;
  country: string;
  region: string;
  timezone: string;
  lat?: number;
  lon?: number;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GEO_TIMEOUT_MS = 1500;

const DEFAULT_GEO: GeoLocationResponse = {
  city: "Caxias do Sul",
  state: "RS",
  country: "BR",
  region: "Rio Grande do Sul",
  timezone: "America/Sao_Paulo",
};

function getString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function getNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function sanitizeIp(rawIp: string): string {
  const ip = rawIp.trim();
  if (!ip) return "";

  if (ip.startsWith("[") && ip.includes("]")) {
    return ip.slice(1, ip.indexOf("]"));
  }

  const ipv4WithPortMatch = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPortMatch) {
    return ipv4WithPortMatch[1];
  }

  if (ip.startsWith("::ffff:")) {
    return ip.replace("::ffff:", "");
  }

  return ip;
}

function getClientIp(request: NextRequest): string {
  const headerCandidates = [
    request.headers.get("x-forwarded-for"),
    request.headers.get("x-real-ip"),
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-client-ip"),
    request.headers.get("true-client-ip"),
  ];

  for (const value of headerCandidates) {
    if (!value) continue;
    const firstIp = value.split(",")[0];
    const sanitized = sanitizeIp(firstIp);
    if (sanitized) {
      return sanitized;
    }
  }

  return "unknown";
}

function isPrivateOrUnknownIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (
    normalized === "unknown" ||
    normalized === "localhost" ||
    normalized === "::1"
  ) {
    return true;
  }

  const ipv4Match = normalized.match(
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/,
  );

  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((part) => Number(part));
    if (
      octets.some((octet) => Number.isNaN(octet) || octet < 0 || octet > 255)
    ) {
      return true;
    }

    const [a, b] = octets;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
    return false;
  }

  // IPv6 locais/privados
  if (normalized.includes(":")) {
    return (
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80")
    );
  }

  return true;
}

async function fetchProviderJson(
  url: string,
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEO_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "website-juridico-karine/1.0",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as unknown;
    if (!payload || typeof payload !== "object") {
      return null;
    }

    return payload as Record<string, unknown>;
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      const errorCode =
        error instanceof Error
          ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ((error as any).cause?.code as string | undefined) || error.name
          : "UNKNOWN";
      console.warn(`[geolocation] Falha ao consultar provider: ${errorCode}`);
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function mapIpApiResponse(data: Record<string, unknown>): GeoLocationResponse {
  return {
    city: getString(data.city) || DEFAULT_GEO.city,
    state: getString(data.region_code) || DEFAULT_GEO.state,
    country: getString(data.country_code) || DEFAULT_GEO.country,
    region: getString(data.region) || DEFAULT_GEO.region,
    timezone: getString(data.timezone) || DEFAULT_GEO.timezone,
    lat: getNumber(data.latitude),
    lon: getNumber(data.longitude),
  };
}

function mapIpWhoResponse(data: Record<string, unknown>): GeoLocationResponse {
  const timezoneRaw = data.timezone;
  const timezone =
    getString(timezoneRaw) ||
    (timezoneRaw && typeof timezoneRaw === "object"
      ? getString((timezoneRaw as Record<string, unknown>).id)
      : undefined);

  return {
    city: getString(data.city) || DEFAULT_GEO.city,
    state: getString(data.region_code) || DEFAULT_GEO.state,
    country: getString(data.country_code) || DEFAULT_GEO.country,
    region: getString(data.region) || DEFAULT_GEO.region,
    timezone: timezone || DEFAULT_GEO.timezone,
    lat: getNumber(data.latitude),
    lon: getNumber(data.longitude),
  };
}

async function resolveWithIpApi(
  ip: string | null,
): Promise<GeoLocationResponse | null> {
  const url = ip ? `https://ipapi.co/${ip}/json/` : "https://ipapi.co/json/";
  const data = await fetchProviderJson(url);
  if (!data) return null;

  if (data.error === true) {
    return null;
  }

  return mapIpApiResponse(data);
}

async function resolveWithIpWho(
  ip: string | null,
): Promise<GeoLocationResponse | null> {
  const url = ip ? `https://ipwho.is/${ip}` : "https://ipwho.is/";
  const data = await fetchProviderJson(url);
  if (!data) return null;

  if (data.success === false) {
    return null;
  }

  return mapIpWhoResponse(data);
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const publicIp = isPrivateOrUnknownIp(ip) ? null : ip;

  // 1) Provider primário
  const primaryGeo = await resolveWithIpApi(publicIp);
  if (primaryGeo) {
    return NextResponse.json(primaryGeo, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // 2) Provider secundário
  const fallbackGeo = await resolveWithIpWho(publicIp);
  if (fallbackGeo) {
    return NextResponse.json(fallbackGeo, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // 3) Fallback local estável (não quebra fluxo de render)
  return NextResponse.json(DEFAULT_GEO, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
