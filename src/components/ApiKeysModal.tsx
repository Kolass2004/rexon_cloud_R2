"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Key, Plus, Trash2, X } from "lucide-react";

type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export function ApiKeysModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [creating, setCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function fetchKeys() {
      const res = await fetch("/api/keys");
      if (!res.ok || cancelled) return;
      const data = await res.json();
      if (!cancelled) {
        setKeys(data.keys || []);
        setLoading(false);
      }
    }

    const t = window.setTimeout(() => {
      setLoading(true);
      setError("");
      void fetchKeys();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open]);

  if (!open) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNewRawKey("");
    setCreating(true);

    try {
      const daysNum = expiresInDays.trim() ? Number(expiresInDays.trim()) : null;
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          expiresInDays: daysNum && Number.isFinite(daysNum) ? daysNum : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create API key.");
        return;
      }

      setNewRawKey(data.apiKey);
      setKeys((prev) => [data.key, ...prev]);
      setName("");
      setExpiresInDays("");
    } catch {
      setError("Network error creating API key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    setError("");
    const res = await fetch(`/api/keys/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not revoke API key.");
      return;
    }
    setKeys((prev) => prev.filter((k) => k.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 text-zinc-200">
              <Key className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">API Keys</h2>
              <p className="text-[11px] text-zinc-400">
                Upload & list files via <code className="font-mono">/api/v1/*</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setNewRawKey("");
              onClose();
            }}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Key name (e.g. Upload Script)"
              className="flex-1 min-w-[180px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={3650}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              placeholder="Days (opt.)"
              className="w-28 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {creating ? "Creating..." : "Create"}
            </button>
          </div>
        </form>

        {newRawKey && (
          <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/40 p-3.5 space-y-2">
            <p className="text-xs font-medium text-emerald-300">
              Copy this key now — it will not be shown again:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-lg bg-zinc-950 px-2.5 py-1.5 text-[11px] font-mono text-emerald-200 border border-emerald-900/50">
                {newRawKey}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(newRawKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-900/70 px-2.5 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-800"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        <div className="max-h-60 overflow-y-auto divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 bg-zinc-950/70">
          {loading ? (
            <p className="p-4 text-center text-xs text-zinc-500">Loading keys...</p>
          ) : keys.length === 0 ? (
            <p className="p-5 text-center text-xs text-zinc-500">
              No API keys created yet.
            </p>
          ) : (
            keys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-zinc-200 truncate">{k.name}</p>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    {k.keyPrefix}••• ·{" "}
                    {k.lastUsedAt
                      ? `Last used ${new Date(k.lastUsedAt).toLocaleDateString()}`
                      : "Never used"}
                    {k.expiresAt
                      ? ` · Exp ${new Date(k.expiresAt).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(k.id)}
                  title="Revoke API key"
                  className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-900/70 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

