import { describe, expect, it } from "vitest";
import {
  buildWeatherSnapshot,
  describeWeather,
  formatPlace,
  type MeteoPayload,
} from "./weather";

const payload: MeteoPayload = {
  timezone: "America/Sao_Paulo",
  current: {
    temperature_2m: 23.2,
    apparent_temperature: 24.4,
    relative_humidity_2m: 30,
    weather_code: 2,
    wind_speed_10m: 12.2,
  },
  daily: {
    time: [
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
    ],
    weather_code: [2, 61, 80, 0, 1],
    temperature_2m_max: [23.1, 19.2, 18.4, 25, 27.3],
    precipitation_probability_max: [30, 80, 60, 5, 10],
  },
};

describe("clima do painel", () => {
  it("traduz o código do tempo", () => {
    expect(describeWeather(2).label).toBe("Parcialmente nublado");
    expect(describeWeather(0).icon).toBe("sun");
    expect(describeWeather(95).icon).toBe("storm");
    expect(describeWeather(999).label).toBe("Tempo instável");
  });

  it("monta a cidade com a UF", () => {
    expect(formatPlace("Caxias do Sul", "BR-RS")).toBe("Caxias do Sul — RS");
    expect(formatPlace("", "")).toBe("");
  });

  it("arredonda a leitura e nomeia os dias a partir de quarta", () => {
    expect(buildWeatherSnapshot(payload, "Caxias do Sul — RS")).toEqual({
      place: "Caxias do Sul — RS",
      temperature: 23,
      apparent: 24,
      humidity: 30,
      wind: 12,
      rain: 30,
      condition: "Parcialmente nublado",
      icon: "cloud-sun",
      days: [
        { label: "Hoje", icon: "cloud-sun", temperature: 23 },
        { label: "Qui", icon: "rain", temperature: 19 },
        { label: "Sex", icon: "rain", temperature: 18 },
        { label: "Sáb", icon: "sun", temperature: 25 },
        { label: "Dom", icon: "cloud-sun", temperature: 27 },
      ],
    });
  });

  it("não inventa leitura quando falta a temperatura", () => {
    expect(buildWeatherSnapshot({ current: {} }, "")).toBeNull();
  });
});
