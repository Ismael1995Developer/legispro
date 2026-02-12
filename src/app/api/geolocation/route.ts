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

export async function GET(request: NextRequest) {
  try {
    // Obter IP do cliente
    const forwarded = request.headers.get("x-forwarded-for");
    const ip = forwarded
      ? forwarded.split(",")[0].trim()
      : request.headers.get("x-real-ip") || "unknown";

    // Se for localhost ou IP privado, usar serviço de geolocalização
    if (
      ip === "unknown" ||
      ip.startsWith("127.") ||
      ip.startsWith("192.168.")
    ) {
      // Fallback: tentar usar serviço público
      const geoResponse = await fetch("https://ipapi.co/json/", {
        headers: {
          "User-Agent": "Mozilla/5.0",
        },
      });

      if (geoResponse.ok) {
        const geoData = await geoResponse.json();
        return NextResponse.json({
          city: geoData.city || "Caxias do Sul",
          state: geoData.region_code || "RS",
          country: geoData.country_code || "BR",
          region: geoData.region || "Rio Grande do Sul",
          timezone: geoData.timezone || "America/Sao_Paulo",
          lat: geoData.latitude,
          lon: geoData.longitude,
        } as GeoLocationResponse);
      }
    } else {
      // Usar ipapi.co para IPs reais
      const geoResponse = await fetch(`https://ipapi.co/${ip}/json/`, {
        headers: {
          "User-Agent": "Mozilla/5.0",
        },
      });

      if (geoResponse.ok) {
        const geoData = await geoResponse.json();
        return NextResponse.json({
          city: geoData.city || "Caxias do Sul",
          state: geoData.region_code || "RS",
          country: geoData.country_code || "BR",
          region: geoData.region || "Rio Grande do Sul",
          timezone: geoData.timezone || "America/Sao_Paulo",
          lat: geoData.latitude,
          lon: geoData.longitude,
        } as GeoLocationResponse);
      }
    }

    // Fallback padrão
    return NextResponse.json({
      city: "Caxias do Sul",
      state: "RS",
      country: "BR",
      region: "Rio Grande do Sul",
      timezone: "America/Sao_Paulo",
    } as GeoLocationResponse);
  } catch (error) {
    console.error("Erro ao detectar localização:", error);
    // Retornar localização padrão em caso de erro
    return NextResponse.json(
      {
        city: "Caxias do Sul",
        state: "RS",
        country: "BR",
        region: "Rio Grande do Sul",
        timezone: "America/Sao_Paulo",
      } as GeoLocationResponse,
      { status: 200 },
    );
  }
}
