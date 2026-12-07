"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Cloud, FolderOpen, Key, KeyRound, LogOut, Shield } from "lucide-react";
import { ApiKeysModal } from "./ApiKeysModal";
import { ChangePasswordModal } from "./ChangePasswordModal";

export function Navbar({
  user,
}: {
  user: {
    name: string;
    email: string;
    role: "ADMIN" | "USER";
  };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="flex h-14 w-full items-center justify-between px-4 sm:px-5">
          <div className="flex items-center gap-4 lg:gap-0">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 lg:w-[276px] lg:shrink-0"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
                <Cloud className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <span className="text-sm font-semibold tracking-tight text-white">
                  Rexon Cloud
                </span>
                <span className="hidden sm:block text-[11px] font-mono text-zinc-500">
                  cloud.rexonspace.in
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-1">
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

          <div className="flex items-center gap-2">
            <div className="hidden md:flex flex-col items-end mr-1">
              <span className="text-xs font-medium text-zinc-200">{user.name}</span>
              <span className="text-[11px] text-zinc-500">{user.email}</span>
            </div>

            <button
              type="button"
              onClick={() => setKeysOpen(true)}
              title="Manage API Keys"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <Key className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">API Keys</span>
            </button>

            <button
              type="button"
              onClick={() => setPwdOpen(true)}
              title="Change Password"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Password</span>
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              title="Sign Out"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} />
      <ApiKeysModal open={keysOpen} onClose={() => setKeysOpen(false)} />
    </>
  );
}

