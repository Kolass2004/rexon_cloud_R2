"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Moon,
  Sun,
} from "lucide-react";
import type { StorageSummary } from "./SideInfoRail";

export type WeatherData = {
  location: { label: string; lat: number; lon: number };
  current: {
    temperature: number | null;
    apparentTemperature: number | null;
    humidity: number | null;
    windSpeed: number | null;
    weatherCode: number;
    isDay: boolean;
  };
};

const WEATHER_STORAGE_KEY = "rexon_cloud_weather_v2";

export function describeWeather(code: number, isDay: boolean) {
  if (code === 0) {
    return { label: isDay ? "Clear sky" : "Clear night", kind: "clear" as const };
  }
  if (code <= 3) {
    return { label: "Partly cloudy", kind: "cloudy" as const };
  }
  if (code === 45 || code === 48) {
    return { label: "Foggy", kind: "cloudy" as const };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "Rain", kind: "rain" as const };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "Snow", kind: "snow" as const };
  }
  if (code >= 95) {
    return { label: "Thunderstorm", kind: "storm" as const };
  }
  return { label: "Cloudy", kind: "cloudy" as const };
}

export function WeatherIcon({
  code,
  isDay,
  className = "h-6 w-6",
}: {
  code: number;
  isDay: boolean;
  className?: string;
}) {
  const { kind } = describeWeather(code, isDay);
  if (kind === "clear") {
    return isDay ? (
      <Sun className={`${className} text-amber-300`} />
    ) : (
      <Moon className={`${className} text-indigo-300`} />
    );
  }
  if (kind === "rain") return <CloudRain className={`${className} text-sky-300`} />;
  if (kind === "snow") return <CloudSnow className={`${className} text-cyan-200`} />;
  if (kind === "storm") return <CloudLightning className={`${className} text-amber-400`} />;
  return <Cloud className={`${className} text-zinc-300`} />;
}

export function useLiveClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const startTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
    };
  }, []);

  const timeText = now
    ? now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

  const shortTimeText = now
    ? now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "--:--";

  const dateText = now
    ? now.toLocaleDateString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Loading date...";

  const timeZone = now
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : "";

  return { now, timeText, shortTimeText, dateText, timeZone };
}

export function useLiveStorage(initialStorage: StorageSummary) {
  const [storage, setStorage] = useState<StorageSummary>(initialStorage);

  useEffect(() => {
    async function refreshStorage() {
      const res = await fetch("/api/storage");
      if (res.ok) {
        setStorage(await res.json());
      }
    }
    window.addEventListener("rexon:storage-updated", refreshStorage);
    return () => window.removeEventListener("rexon:storage-updated", refreshStorage);
  }, []);

  return storage;
}

export function useWeather() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState("");

  const loadWeather = useCallback(
    async (
      params: { lat?: number; lon?: number; city?: string; label?: string },
      persist = false
    ) => {
      setWeatherLoading(true);
      setWeatherError("");
      try {
        const qs = new URLSearchParams();
        if (params.city) {
          qs.set("city", params.city);
        } else if (
          typeof params.lat === "number" &&
          typeof params.lon === "number"
        ) {
          qs.set("lat", String(params.lat));
          qs.set("lon", String(params.lon));
          if (params.label) qs.set("label", params.label);
        }

        const res = await fetch(`/api/weather?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setWeatherError(data.error || "Weather unavailable");
          return;
        }
        setWeather(data);
        if (persist) {
          localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(data.location));
        }
        window.dispatchEvent(
          new CustomEvent("rexon:weather-updated", { detail: data })
        );
      } catch {
        setWeatherError("Weather offline");
      } finally {
        setWeatherLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      localStorage.removeItem("rexon_cloud_weather_location");
      const savedRaw = localStorage.getItem(WEATHER_STORAGE_KEY);
      if (savedRaw) {
        try {
          const saved = JSON.parse(savedRaw) as {
            lat: number;
            lon: number;
            label?: string;
          };
          if (typeof saved.lat === "number" && typeof saved.lon === "number") {
            void loadWeather(saved);
            return;
          }
        } catch {
          // ignore invalid saved data
        }
      }

      void loadWeather({ city: "Madurai" });
    }, 0);

    function onWeatherUpdated(e: Event) {
      const custom = e as CustomEvent<WeatherData>;
      if (custom.detail) {
        setWeather(custom.detail);
      }
    }
    window.addEventListener("rexon:weather-updated", onWeatherUpdated);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("rexon:weather-updated", onWeatherUpdated);
    };
  }, [loadWeather]);

  return { weather, weatherLoading, weatherError, loadWeather };
}

