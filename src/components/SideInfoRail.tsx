"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Globe,
  HardDrive,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Wind,
} from "lucide-react";
import { formatBytes } from "@/lib/format";

export type StorageCategoryStat = {
  count: number;
  bytes: number;
};

export type StorageSummary = {
  userFiles: number;
  userBytes: number;
  userPublic: number;
  userPrivate: number;
  userDownloads: number;
  bucketFiles: number;
  bucketBytes: number;
  bucketDownloads: number;
  quotaBytes: number;
  availableBytes: number;
  bucketName: string;
  serveMode: "proxy" | "redirect";
  r2Configured: boolean;
  categories: {
    images: StorageCategoryStat;
    media: StorageCategoryStat;
    docs: StorageCategoryStat;
    other: StorageCategoryStat;
  };
  latestFile: { filename: string; slug: string; size: number } | null;
  largestFile: { filename: string; slug: string; size: number } | null;
};

type WeatherData = {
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

function describeWeather(code: number, isDay: boolean) {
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

function WeatherIcon({ code, isDay }: { code: number; isDay: boolean }) {
  const { kind } = describeWeather(code, isDay);
  if (kind === "clear") {
    return isDay ? (
      <Sun className="h-6 w-6 text-amber-300" />
    ) : (
      <Moon className="h-6 w-6 text-indigo-300" />
    );
  }
  if (kind === "rain") return <CloudRain className="h-6 w-6 text-sky-300" />;
  if (kind === "snow") return <CloudSnow className="h-6 w-6 text-cyan-200" />;
  if (kind === "storm") return <CloudLightning className="h-6 w-6 text-amber-400" />;
  return <Cloud className="h-6 w-6 text-zinc-300" />;
}

export function SideInfoRail({
  initialStorage,
}: {
  initialStorage: StorageSummary;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [storage, setStorage] = useState<StorageSummary>(initialStorage);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState("");
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState("");

  // Live clock (scheduled asynchronously so SSR/hydration stays clean)
  useEffect(() => {
    const startTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
    };
  }, []);

  // Listen for uploads / deletes / toggles across the app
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

    return () => window.clearTimeout(timer);
  }, [loadWeather]);

  async function handleCitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cityInput.trim()) return;
    await loadWeather({ city: cityInput.trim() }, true);
    setEditingCity(false);
    setCityInput("");
  }

  const timeText = now
    ? now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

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

  const quotaPct = Math.min(
    100,
    Math.round((storage.bucketBytes / Math.max(1, storage.quotaBytes)) * 100)
  );
  const userPct = Math.min(
    100,
    Math.round((storage.userBytes / Math.max(1, storage.quotaBytes)) * 100)
  );

  const totalFilesCount = Math.max(1, storage.userPublic + storage.userPrivate);
  const publicPct = Math.round((storage.userPublic / totalFilesCount) * 100);

  return (
    <aside className="px-4 sm:px-5 pt-5 lg:pt-0 lg:px-0 lg:fixed lg:left-5 lg:top-[77px] lg:bottom-5 lg:w-64 lg:z-20">
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:h-full lg:flex-col gap-4">
        {/* Time & Date */}
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
            <span>Local Time</span>
            {timeZone && (
              <span className="truncate max-w-[120px] font-mono normal-case">
                {timeZone}
              </span>
            )}
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-white">
            {timeText}
          </p>
          <p className="mt-1 text-xs text-zinc-400">{dateText}</p>
        </div>

        {/* Weather */}
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setEditingCity((v) => !v)}
              title="Change location"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white truncate"
            >
              <MapPin className="h-3 w-3 shrink-0 text-zinc-500" />
              <span className="truncate">
                {weather?.location.label || "Weather"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                weather
                  ? loadWeather(weather.location)
                  : loadWeather({ city: "Madurai" })
              }
              title="Refresh weather"
              className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <RefreshCw
                className={`h-3 w-3 ${weatherLoading ? "animate-spin" : ""}`}
              />
            </button>
          </div>

          {editingCity && (
            <form onSubmit={handleCitySubmit} className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="City (e.g. Madurai)"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white placeholder-zinc-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
              >
                Set
              </button>
            </form>
          )}

          {weather ? (
            <div className="mt-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-semibold text-white">
                    {weather.current.temperature !== null
                      ? `${Math.round(weather.current.temperature)}°C`
                      : "--"}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {
                      describeWeather(
                        weather.current.weatherCode,
                        weather.current.isDay
                      ).label
                    }
                  </p>
                </div>
                <WeatherIcon
                  code={weather.current.weatherCode}
                  isDay={weather.current.isDay}
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="h-3 w-3 text-sky-400" />
                  {weather.current.humidity ?? "--"}% RH
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="h-3 w-3 text-zinc-400" />
                  {weather.current.windSpeed ?? "--"} km/h
                </span>
              </div>
            </div>
          ) : weatherError ? (
            <p className="mt-3 text-xs text-red-300">{weatherError}</p>
          ) : (
            <p className="mt-3 text-xs text-zinc-500">Loading weather...</p>
          )}
        </div>

        {/* Storage Space */}
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4 flex flex-col justify-between gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-medium text-zinc-400">
                <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                Storage Space
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  storage.r2Configured
                    ? "bg-emerald-950/60 text-emerald-300 border border-emerald-900/60"
                    : "bg-amber-950/60 text-amber-300 border border-amber-900/60"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    storage.r2Configured ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {storage.r2Configured ? "R2 Online" : "Offline"}
              </span>
            </div>

            <div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-base font-semibold text-white">
                  {formatBytes(storage.userBytes)}
                </span>
                <span className="text-[11px] text-zinc-500">
                  {formatBytes(storage.availableBytes)} free
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${Math.max(userPct, storage.userBytes > 0 ? 2 : 0)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3 w-3 text-emerald-400" />
                  {storage.userPublic} public
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-zinc-400" />
                  {storage.userPrivate} private
                </span>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{
                    width: `${
                      storage.userPublic + storage.userPrivate > 0 ? publicPct : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* File Breakdown */}
            <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-2.5 space-y-2">
              <p className="text-[10px] uppercase tracking-wider font-medium text-zinc-500">
                File Types ({storage.userFiles})
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(
                  [
                    ["Images", storage.categories.images],
                    ["Media", storage.categories.media],
                    ["Docs", storage.categories.docs],
                    ["Other", storage.categories.other],
                  ] as const
                ).map(([label, stat]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-zinc-800/70 bg-zinc-900/70 px-2 py-1.5"
                  >
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>{label}</span>
                      <span className="font-mono text-zinc-300">{stat.count}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] font-mono text-zinc-500">
                      {formatBytes(stat.bytes)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Latest & Largest File */}
            {(storage.latestFile || storage.largestFile) && (
              <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-2.5 space-y-1.5 text-[11px]">
                {storage.latestFile && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 shrink-0">Latest</span>
                    <a
                      href={`/${storage.latestFile.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      title={storage.latestFile.filename}
                      className="truncate font-mono text-zinc-200 hover:text-white hover:underline"
                    >
                      /{storage.latestFile.slug}
                    </a>
                  </div>
                )}
                {storage.largestFile && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 shrink-0">Largest</span>
                    <span className="truncate text-zinc-300">
                      {formatBytes(storage.largestFile.size)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-800/80 pt-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-zinc-400">
              <span>R2 Bucket</span>
              <span className="font-mono text-zinc-200 truncate max-w-[120px]">
                {storage.bucketName}
              </span>
            </div>
            <div className="flex items-center justify-between text-zinc-400">
              <span>Bucket Total</span>
              <span className="text-zinc-200">
                {formatBytes(storage.bucketBytes)} ({quotaPct}%)
              </span>
            </div>
            <div className="flex items-center justify-between text-zinc-400">
              <span>Total Hits</span>
              <span className="text-zinc-200">{storage.bucketDownloads}</span>
            </div>
            <div className="flex items-center justify-between text-zinc-400">
              <span>Serve Mode</span>
              <span className="font-mono text-zinc-200">{storage.serveMode}</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
