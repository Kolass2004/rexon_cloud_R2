"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Files,
  Globe,
  HardDrive,
  Lock,
  Mail,
  Pencil,
  Search,
  Send,
  Settings2,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { formatBytes, type SerializedFile } from "@/lib/format";

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "USER";
  isActive: boolean;
  createdAt: string;
  fileCount: number;
  totalBytes: number;
};

export type AdminStats = {
  totalUsers: number;
  activeUsers: number;
  totalFiles: number;
  publicFiles: number;
  privateFiles: number;
  totalBytes: number;
  totalDownloads: number;
};

export type AdminDiagnostics = {
  r2Configured: boolean;
  gmailConfigured: boolean;
  serveMode: "proxy" | "redirect";
  appUrl: string;
};

const R2_CORS_SNIPPET = JSON.stringify(
  [
    {
      AllowedOrigins: ["https://cloud.rexonspace.in", "http://localhost:3000"],
      AllowedMethods: ["PUT", "GET", "HEAD"],
      AllowedHeaders: ["*"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: 3600,
    },
  ],
  null,
  2
);

export function AdminClient({
  currentUserId,
  initialStats,
  initialDiagnostics,
  initialUsers,
  initialFiles,
}: {
  currentUserId: string;
  initialStats: AdminStats;
  initialDiagnostics: AdminDiagnostics;
  initialUsers: AdminUserRow[];
  initialFiles: SerializedFile[];
}) {
  const [tab, setTab] = useState<"users" | "files" | "config">("users");
  const [stats, setStats] = useState<AdminStats>(initialStats);
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [files, setFiles] = useState<SerializedFile[]>(initialFiles);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Create account form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"USER" | "ADMIN">("USER");
  const [password, setPassword] = useState("");
  const [sendInviteEmail, setSendInviteEmail] = useState(false);
  const [creating, setCreating] = useState(false);

  // Files tab search & actions
  const [fileQuery, setFileQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCors, setCopiedCors] = useState(false);
  const [confirmUserDeleteId, setConfirmUserDeleteId] = useState<string | null>(null);
  const [confirmFileDeleteId, setConfirmFileDeleteId] = useState<string | null>(null);

  const router = useRouter();
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [savingUserEdit, setSavingUserEdit] = useState(false);

  // Test email
  const [testEmailTo, setTestEmailTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  const origin = initialDiagnostics.appUrl;

  const filteredFiles = useMemo(() => {
    const q = fileQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.filename.toLowerCase().includes(q) ||
        f.slug.toLowerCase().includes(q) ||
        f.owner?.email.toLowerCase().includes(q)
    );
  }, [files, fileQuery]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreating(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          role,
          password: sendInviteEmail ? "" : password,
          sendInviteEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create account." });
      } else {
        setName("");
        setEmail("");
        setPassword("");
        setRole("USER");
        setUsers((prev) => [data.user, ...prev]);
        setStats((prev) => ({
          ...prev,
          totalUsers: prev.totalUsers + 1,
          activeUsers: prev.activeUsers + (data.user.isActive ? 1 : 0),
        }));
        setNotice({
          type: "ok",
          text:
            data.warning ||
            (data.emailSent
              ? `Account created for ${data.user.email} and invite sent via Gmail.`
              : `Account created for ${data.user.email}.`),
        });
      }
    } catch {
      setNotice({ type: "err", text: "Network error creating user." });
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(
    userId: string,
    payload: {
      name?: string;
      email?: string;
      role?: "ADMIN" | "USER";
      isActive?: boolean;
      action?: "send-reset";
    }
  ) {
    setNotice(null);
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Action failed." });
      return false;
    }
    if (data.message) {
      setNotice({ type: "ok", text: data.message });
    }
    if (data.user) {
      const prevUser = users.find((u) => u.id === userId);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u))
      );
      if (prevUser && prevUser.isActive !== data.user.isActive) {
        setStats((prev) => ({
          ...prev,
          activeUsers: prev.activeUsers + (data.user.isActive ? 1 : -1),
        }));
      }
      if (userId === currentUserId) {
        router.refresh();
      }
    }
    return true;
  }

  async function saveUserEdit(userId: string) {
    setSavingUserEdit(true);
    try {
      const ok = await updateUser(userId, {
        name: editUserName.trim(),
        email: editUserEmail.trim(),
      });
      if (ok) {
        setEditingUserId(null);
        setNotice({ type: "ok", text: "Account details updated." });
      }
    } finally {
      setSavingUserEdit(false);
    }
  }

  async function deleteUser(userId: string) {
    setNotice(null);
    const res = await fetch(`/api/admin/users/${userId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not delete user." });
      return;
    }
    const targetUser = users.find((u) => u.id === userId);
    const removedFiles = files.filter((f) => f.userId === userId);
    const removedPublic = removedFiles.filter((f) => f.isPublic).length;
    const removedBytes = removedFiles.reduce((acc, f) => acc + f.size, 0);

    setUsers((prev) => prev.filter((u) => u.id !== userId));
    setFiles((prev) => prev.filter((f) => f.userId !== userId));
    setStats((prev) => ({
      ...prev,
      totalUsers: Math.max(0, prev.totalUsers - 1),
      activeUsers: Math.max(
        0,
        prev.activeUsers - (targetUser?.isActive ? 1 : 0)
      ),
      totalFiles: Math.max(0, prev.totalFiles - (targetUser?.fileCount ?? removedFiles.length)),
      publicFiles: Math.max(0, prev.publicFiles - removedPublic),
      privateFiles: Math.max(
        0,
        prev.privateFiles - (removedFiles.length - removedPublic)
      ),
      totalBytes: Math.max(0, prev.totalBytes - (targetUser?.totalBytes ?? removedBytes)),
    }));
    setConfirmUserDeleteId(null);
    setNotice({ type: "ok", text: "User and their files were deleted." });
    window.dispatchEvent(new Event("rexon:storage-updated"));
  }

  async function toggleFileVisibility(file: SerializedFile) {
    const nextPublic = !file.isPublic;
    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, isPublic: nextPublic } : f))
    );
    setStats((prev) => ({
      ...prev,
      publicFiles: prev.publicFiles + (nextPublic ? 1 : -1),
      privateFiles: prev.privateFiles + (nextPublic ? -1 : 1),
    }));

    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: nextPublic }),
    });
    if (!res.ok) {
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, isPublic: file.isPublic } : f))
      );
      setStats((prev) => ({
        ...prev,
        publicFiles: prev.publicFiles + (nextPublic ? -1 : 1),
        privateFiles: prev.privateFiles + (nextPublic ? 1 : -1),
      }));
    } else if (file.userId === currentUserId) {
      window.dispatchEvent(new Event("rexon:storage-updated"));
    }
  }

  async function deleteFile(fileId: string) {
    const target = files.find((f) => f.id === fileId);
    const res = await fetch(`/api/files/${fileId}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmFileDeleteId(null);
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      if (target) {
        setStats((prev) => ({
          ...prev,
          totalFiles: Math.max(0, prev.totalFiles - 1),
          publicFiles: Math.max(0, prev.publicFiles - (target.isPublic ? 1 : 0)),
          privateFiles: Math.max(0, prev.privateFiles - (target.isPublic ? 0 : 1)),
          totalBytes: Math.max(0, prev.totalBytes - target.size),
        }));
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.userId
              ? {
                  ...u,
                  fileCount: Math.max(0, u.fileCount - 1),
                  totalBytes: Math.max(0, u.totalBytes - target.size),
                }
              : u
          )
        );
      }
      window.dispatchEvent(new Event("rexon:storage-updated"));
    }
  }

  async function handleTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSendingTest(true);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmailTo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed sending test email." });
      } else {
        setNotice({ type: "ok", text: data.message });
      }
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <div className="w-full px-4 sm:px-5 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Admin Panel</h1>
          <p className="text-xs text-zinc-400">
            Manage accounts, file access, Cloudflare R2 storage, and Gmail resets.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "users"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Users
          </button>
          <button
            type="button"
            onClick={() => setTab("files")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "files"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Files className="h-3.5 w-3.5" />
            All Files
          </button>
          <button
            type="button"
            onClick={() => setTab("config")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "config"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Config
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Users</span>
            <Users className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xl font-semibold text-white">
            {stats.activeUsers}
            <span className="text-xs font-normal text-zinc-500">
              {" "}
              / {stats.totalUsers} active
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Files</span>
            <Files className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xl font-semibold text-white">
            {stats.totalFiles}
            <span className="text-xs font-normal text-zinc-500">
              {" "}
              ({stats.publicFiles} pub · {stats.privateFiles} priv)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>R2 Storage</span>
            <HardDrive className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xl font-semibold text-white">
            {formatBytes(stats.totalBytes)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Hits</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xl font-semibold text-white">
            {stats.totalDownloads}
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            notice.type === "ok"
              ? "border-emerald-900/60 bg-emerald-950/40 text-emerald-300"
              : "border-red-900/60 bg-red-950/40 text-red-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {tab === "users" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Create Account Form */}
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 h-fit">
            <div className="flex items-center gap-2 mb-4">
              <UserPlus className="h-4 w-4 text-zinc-300" />
              <h2 className="text-sm font-semibold text-white">
                Create Account
              </h2>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@rexonspace.in"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value === "ADMIN" ? "ADMIN" : "USER")
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-zinc-500 focus:outline-none"
                >
                  <option value="USER">USER (Standard uploader)</option>
                  <option value="ADMIN">ADMIN (Full access)</option>
                </select>
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendInviteEmail}
                  onChange={(e) => setSendInviteEmail(e.target.checked)}
                  className="rounded border-zinc-700"
                />
                Send Gmail password-setup link
              </label>

              {!sendInviteEmail && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Initial Password (4+ characters)
                  </label>
                  <input
                    type="password"
                    required={!sendInviteEmail}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-white py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create Account"}
              </button>
            </form>
          </section>

          {/* Users Table */}
          <section className="lg:col-span-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 overflow-hidden">
            <div className="border-b border-zinc-800/80 px-5 py-4">
              <h2 className="text-sm font-semibold text-white">Accounts</h2>
            </div>

            <div className="divide-y divide-zinc-800/70">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const isEditingUser = editingUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      {isEditingUser ? (
                        <div className="flex flex-wrap items-center gap-2 max-w-xl">
                          <input
                            type="text"
                            value={editUserName}
                            onChange={(e) => setEditUserName(e.target.value)}
                            placeholder="Name"
                            className="flex-1 min-w-[140px] rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white focus:outline-none"
                          />
                          <input
                            type="email"
                            value={editUserEmail}
                            onChange={(e) => setEditUserEmail(e.target.value)}
                            placeholder="Email"
                            className="flex-1 min-w-[180px] rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingUserEdit}
                            onClick={() => saveUserEdit(u.id)}
                            className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
                          >
                            {savingUserEdit ? "Saving..." : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUserId(null)}
                            className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-white">
                              {u.name}
                            </span>
                            {isSelf && (
                              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                You
                              </span>
                            )}
                            {!u.isActive && (
                              <span className="rounded bg-red-950/60 border border-red-900/60 px-1.5 py-0.5 text-[10px] text-red-300">
                                Disabled
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 truncate">{u.email}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {u.fileCount} files · {formatBytes(u.totalBytes)}
                          </p>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUserId(u.id);
                          setEditUserName(u.name);
                          setEditUserEmail(u.email);
                        }}
                        title="Edit name & email"
                        className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <select
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) =>
                          updateUser(u.id, {
                            role: e.target.value === "ADMIN" ? "ADMIN" : "USER",
                          })
                        }
                        className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 disabled:opacity-50"
                      >
                        <option value="USER">USER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>

                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                          u.isActive
                            ? "border-emerald-900/60 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950"
                            : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </button>

                      <button
                        type="button"
                        onClick={() => updateUser(u.id, { action: "send-reset" })}
                        title="Send password reset link via Gmail"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      >
                        <Mail className="h-3 w-3" />
                        Reset mail
                      </button>

                      {!isSelf && (
                        confirmUserDeleteId === u.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deleteUser(u.id)}
                              className="rounded-lg bg-red-600 px-2 py-1 text-xs text-white hover:bg-red-500"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUserDeleteId(null)}
                              className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-400"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUserDeleteId(u.id)}
                            title="Delete user and all their files"
                            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:border-red-900/70 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === "files" && (
        <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-5 py-4">
            <h2 className="text-sm font-semibold text-white">
              All Stored Files ({filteredFiles.length})
            </h2>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={fileQuery}
                onChange={(e) => setFileQuery(e.target.value)}
                placeholder="Filter by file, slug, or owner..."
                className="w-64 rounded-lg border border-zinc-800 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          {filteredFiles.length === 0 ? (
            <p className="px-6 py-12 text-center text-xs text-zinc-500">
              No files found.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {filteredFiles.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-white">
                        {file.filename}
                      </span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                        {formatBytes(file.size)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      <span className="font-mono text-zinc-400">
                        {origin}/{file.slug}
                      </span>{" "}
                      · Owner: {file.owner?.email || "Unknown"} · {file.downloads} hits
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFileVisibility(file)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                        file.isPublic
                          ? "border-emerald-900/60 bg-emerald-950/40 text-emerald-300"
                          : "border-zinc-800 bg-zinc-950 text-zinc-300"
                      }`}
                    >
                      {file.isPublic ? (
                        <>
                          <Globe className="h-3 w-3" /> Public
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" /> Private
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(`${origin}/${file.slug}`);
                        setCopiedId(file.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      {copiedId === file.id ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>

                    <a
                      href={`/${file.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:bg-zinc-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>

                    {confirmFileDeleteId === file.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => deleteFile(file.id)}
                          className="rounded-lg bg-red-600 px-2 py-1 text-xs text-white"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmFileDeleteId(null)}
                          className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-400"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmFileDeleteId(file.id)}
                        className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "config" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Environment Status</h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <span className="text-zinc-300">Cloudflare R2 Credentials</span>
                {initialDiagnostics.r2Configured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                    <XCircle className="h-3.5 w-3.5" /> Missing
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <span className="text-zinc-300">Gmail SMTP Credentials</span>
                {initialDiagnostics.gmailConfigured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                    <XCircle className="h-3.5 w-3.5" /> Missing
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <span className="text-zinc-300">Direct File Serve Mode</span>
                <span className="font-mono text-zinc-200">
                  {initialDiagnostics.serveMode}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <span className="text-zinc-300">Configured APP_URL</span>
                <span className="font-mono text-zinc-200">
                  {initialDiagnostics.appUrl}
                </span>
              </div>
            </div>

            <form onSubmit={handleTestEmail} className="pt-2 space-y-2.5">
              <label className="block text-xs font-medium text-zinc-300">
                Test Gmail SMTP Delivery
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="Recipient email (defaults to yours)"
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingTest || !initialDiagnostics.gmailConfigured}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingTest ? "Sending..." : "Send Test"}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Cloudflare R2 Bucket CORS Policy
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Paste this into R2 → Bucket → Settings → CORS Policy for direct browser uploads.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(R2_CORS_SNIPPET);
                  setCopiedCors(true);
                  setTimeout(() => setCopiedCors(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                {copiedCors ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy
              </button>
            </div>

            <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-[11px] font-mono text-zinc-300">
              {R2_CORS_SNIPPET}
            </pre>
          </section>
        </div>
      )}
    </div>
  );
}
