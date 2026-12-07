"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Cloud,
  Droplets,
  FolderOpen,
  HardDrive,
  Key,
  KeyRound,
  LogOut,
  MapPin,
  Menu,
  Pencil,
  RefreshCw,
  Shield,
  UserRound,
  Wind,
  X,
} from "lucide-react";
import { formatBytes } from "@/lib/format";
import { ApiKeysModal } from "./ApiKeysModal";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { EditProfileModal } from "./EditProfileModal";
import {
  describeWeather,
  useLiveClock,
  useLiveStorage,
  useWeather,
  WeatherIcon,
} from "./CloudTelemetryHooks";
import type { StorageSummary } from "./SideInfoRail";

export function Navbar({
  user,
  initialStorage,
}: {
  user: {
    name: string;
    email: string;
    role: "ADMIN" | "USER";
  };
  initialStorage?: StorageSummary;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const { shortTimeText, dateText } = useLiveClock();
  const { weather, weatherLoading, loadWeather } = useWeather();
  const fallbackStorage: StorageSummary = initialStorage ?? {
    userFiles: 0,
    userBytes: 0,
    userPublic: 0,
    userPrivate: 0,
    userDownloads: 0,
    bucketFiles: 0,
    bucketBytes: 0,
    bucketDownloads: 0,
    quotaBytes: 10 * 1024 ** 3,
    availableBytes: 10 * 1024 ** 3,
    bucketName: "r2",
    serveMode: "proxy",
    r2Configured: false,
    categories: {
      images: { count: 0, bytes: 0 },
      media: { count: 0, bytes: 0 },
      docs: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    },
    latestFile: null,
    largestFile: null,
  };
  const storage = useLiveStorage(fallbackStorage);

  async function handleLogout() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleCitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cityInput.trim()) return;
    await loadWeather({ city: cityInput.trim() }, true);
    setEditingCity(false);
    setCityInput("");
  }

  const cityShort = weather?.location.label.split(",")[0] || "Madurai";
  const tempText =
    weather?.current.temperature !== null && weather?.current.temperature !== undefined
      ? `${Math.round(weather.current.temperature)}°C`
      : "--°";

  const userPct = Math.min(
    100,
    Math.round((storage.userBytes / Math.max(1, storage.quotaBytes)) * 100)
  );

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-3 lg:gap-0 min-w-0">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 lg:w-[276px] lg:shrink-0 min-w-0"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-zinc-950">
                <Cloud className="h-4 w-4" />
              </div>
              <div className="leading-tight min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-white">
                  Rexon Cloud
                </span>
                <span className="hidden sm:block text-[11px] font-mono text-zinc-500">
                  cloud.rexonspace.in
                </span>
              </div>
            </Link>

            {/* Desktop nav */}
            <nav className="hidden lg:flex items-center gap-1">
              <Link
                href="/dashboard"
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname.startsWith("/dashboard")
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Files
              </Link>

              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    pathname.startsWith("/admin")
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin Panel
                </Link>
              )}
            </nav>
          </div>

          {/* Mobile right controls: Weather pill + Menu button */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              title="Weather & Info"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
            >
              {weather ? (
                <WeatherIcon
                  code={weather.current.weatherCode}
                  isDay={weather.current.isDay}
                  className="h-3.5 w-3.5 shrink-0"
                />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              )}
              <span className="font-semibold">{tempText}</span>
              <span className="text-zinc-400 max-w-[84px] truncate">
                {cityShort}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-200 hover:bg-zinc-800"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Desktop right controls */}
          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title="Edit name & email"
              className="group flex items-center gap-2 rounded-lg px-2 py-1 mr-1 text-right hover:bg-zinc-900 transition"
            >
              <div className="flex flex-col items-end">
                <span className="text-xs font-medium text-zinc-200 group-hover:text-white">
                  {user.name}
                </span>
                <span className="text-[11px] text-zinc-500">{user.email}</span>
              </div>
              <Pencil className="h-3 w-3 text-zinc-500 group-hover:text-zinc-200" />
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title="Edit Profile"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <UserRound className="h-3.5 w-3.5" />
              <span>Profile</span>
            </button>

            <button
              type="button"
              onClick={() => setKeysOpen(true)}
              title="Manage API Keys"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <Key className="h-3.5 w-3.5" />
              <span>API Keys</span>
            </button>

            <button
              type="button"
              onClick={() => setPwdOpen(true)}
              title="Change Password"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Password</span>
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              title="Sign Out"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        {/* Mobile expandable menu bar drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-zinc-800/80 bg-zinc-950 px-3 sm:px-5 py-4 space-y-3 max-h-[82vh] overflow-y-auto">
            {/* Weather & Clock */}
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCity((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{weather?.location.label || "Madurai, IN"}</span>
                  <span className="text-[10px] text-zinc-500">(change)</span>
                </button>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-zinc-400">
                    {shortTimeText} · {dateText}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      weather
                        ? loadWeather(weather.location)
                        : loadWeather({ city: "Madurai" })
                    }
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${weatherLoading ? "animate-spin" : ""}`}
                    />
                  </button>
                </div>
              </div>

              {editingCity && (
                <form onSubmit={handleCitySubmit} className="flex gap-1.5">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="City (e.g. Madurai)"
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white placeholder-zinc-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950"
                  >
                    Set
                  </button>
                </form>
              )}

              {weather && (
                <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
                  <div className="flex items-center gap-3">
                    <WeatherIcon
                      code={weather.current.weatherCode}
                      isDay={weather.current.isDay}
                      className="h-6 w-6"
                    />
                    <div>
                      <p className="text-base font-semibold text-white">
                        {tempText}{" "}
                        <span className="text-xs font-normal text-zinc-400">
                          ·{" "}
                          {
                            describeWeather(
                              weather.current.weatherCode,
                              weather.current.isDay
                            ).label
                          }
                        </span>
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-0.5">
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
                  </div>
                </div>
              )}
            </div>

            {/* Storage summary */}
            {initialStorage && (
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                    <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                    Storage Space
                  </span>
                  <span className="text-zinc-400">
                    {formatBytes(storage.userBytes)} / {formatBytes(storage.quotaBytes)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-white"
                    style={{
                      width: `${Math.max(userPct, storage.userBytes > 0 ? 2 : 0)}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>
                    {storage.userPublic} public · {storage.userPrivate} private
                  </span>
                  <span className="font-mono text-zinc-300">
                    {storage.bucketName}
                  </span>
                </div>
              </div>
            )}

            {/* Navigation */}
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                  pathname.startsWith("/dashboard")
                    ? "border-zinc-700 bg-zinc-800 text-white"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300"
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Files
              </Link>

              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                    pathname.startsWith("/admin")
                      ? "border-zinc-700 bg-zinc-800 text-white"
                      : "border-zinc-800 bg-zinc-900 text-zinc-300"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin Panel
                </Link>
              )}
            </div>

            {/* Account & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-200 truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">{user.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setProfileOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <UserRound className="h-3.5 w-3.5" />
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setKeysOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <Key className="h-3.5 w-3.5" />
                  API Keys
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPwdOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Password
                </button>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} />
      <ApiKeysModal open={keysOpen} onClose={() => setKeysOpen(false)} />
      {profileOpen && (
        <EditProfileModal
          initialName={user.name}
          initialEmail={user.email}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </>
  );
}
