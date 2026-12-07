"use client";

import { useState } from "react";
import {
  Droplets,
  Globe,
  HardDrive,
  Lock,
  MapPin,
  RefreshCw,
  Wind,
} from "lucide-react";
import { formatBytes } from "@/lib/format";
import {
  describeWeather,
  useLiveClock,
  useLiveStorage,
  useWeather,
  WeatherIcon,
} from "./CloudTelemetryHooks";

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

export function SideInfoRail({
  initialStorage,
}: {
  initialStorage: StorageSummary;
}) {
  const { timeText, dateText, timeZone } = useLiveClock();
  const storage = useLiveStorage(initialStorage);
  const { weather, weatherLoading, weatherError, loadWeather } = useWeather();
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState("");

  async function handleCitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cityInput.trim()) return;
    await loadWeather({ city: cityInput.trim() }, true);
    setEditingCity(false);
    setCityInput("");
  }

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
    <aside className="hidden lg:block lg:fixed lg:left-5 lg:top-[77px] lg:bottom-5 lg:w-64 lg:z-20">
      <div className="flex h-full flex-col gap-4">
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
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4 flex flex-col justify-between gap-3 flex-1 min-h-0 overflow-y-auto">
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
