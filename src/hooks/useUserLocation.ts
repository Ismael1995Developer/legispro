"use client";

import { useState, useEffect } from "react";
import { useCookieConsent } from "./useCookieConsent";

interface UserLocation {
  city: string;
  state: string;
  country: string;
  region: string;
  isLoading: boolean;
  error: string | null;
}

export function useUserLocation() {
  const { preferences, hasConsent } = useCookieConsent();
  const [location, setLocation] = useState<UserLocation>({
    city: "Caxias do Sul",
    state: "RS",
    country: "BR",
    region: "Rio Grande do Sul",
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      setLocation((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    if (!hasConsent || !preferences?.analytics) {
      setLocation((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    // Verificar se já temos localização salva
    const stored = localStorage.getItem("user-location");
    if (stored) {
      try {
        const data = JSON.parse(stored);
        // Verificar se não expirou (24 horas)
        if (
          data.timestamp &&
          Date.now() - data.timestamp < 24 * 60 * 60 * 1000
        ) {
          setLocation({
            ...data.location,
            isLoading: false,
            error: null,
          });
          return;
        }
      } catch (error) {
        console.error("Erro ao carregar localização:", error);
      }
    }

    // Buscar localização
    const fetchLocation = async () => {
      try {
        const response = await fetch("/api/geolocation");
        if (response.ok) {
          const data = await response.json();
          const locationData = {
            city: data.city || "Caxias do Sul",
            state: data.state || "RS",
            country: data.country || "BR",
            region: data.region || "Rio Grande do Sul",
            isLoading: false,
            error: null,
          };

          setLocation(locationData);

          // Salvar no localStorage
          localStorage.setItem(
            "user-location",
            JSON.stringify({
              location: locationData,
              timestamp: Date.now(),
            }),
          );
        } else {
          throw new Error("Erro ao buscar localização");
        }
      } catch (error) {
        console.error("Erro ao detectar localização:", error);
        setLocation((prev) => ({
          ...prev,
          isLoading: false,
          error: "Não foi possível detectar a localização",
        }));
      }
    };

    fetchLocation();
  }, [hasConsent, preferences.analytics]);

  return location;
}
