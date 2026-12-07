"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  File as FileIcon,
  Globe,
  Lock,
  Pencil,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { formatBytes, type SerializedFile } from "@/lib/format";

type UploadItem = {
  id: string;
  filename: string;
  size: number;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
  slug?: string;
};

function putWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`R2 upload failed with HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => {
      reject(new Error("CORS_OR_NETWORK_ERROR"));
    };
    xhr.send(file);
  });
}

export function DashboardClient({
  initialFiles,
  initialTotalBytes,
  r2Configured,
  appUrl,
}: {
  initialFiles: SerializedFile[];
  initialTotalBytes: number;
  r2Configured: boolean;
  appUrl: string;
}) {
  const [files, setFiles] = useState<SerializedFile[]>(initialFiles);
  const [totalBytes, setTotalBytes] = useState(initialTotalBytes);
  const [query, setQuery] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "public" | "private">("all");
  const [defaultPublic, setDefaultPublic] = useState(false);
  const [customSlug, setCustomSlug] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFilename, setEditFilename] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editError, setEditError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const origin = appUrl;

  const refreshFiles = useCallback(async () => {
    const res = await fetch("/api/files");
    if (!res.ok) return;
    const data = await res.json();
    setFiles(data.files);
    setTotalBytes(data.totalBytes);
    window.dispatchEvent(new Event("rexon:storage-updated"));
  }, []);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (visibilityFilter === "public" && !f.isPublic) return false;
      if (visibilityFilter === "private" && f.isPublic) return false;
      if (
        q &&
        !f.filename.toLowerCase().includes(q) &&
        !f.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [files, query, visibilityFilter]);

  async function uploadSingleFile(file: File, slugOverride: string, isPublic: boolean) {
    const itemId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setUploads((prev) => [
      {
        id: itemId,
        filename: file.name,
        size: file.size,
        progress: 0,
        status: "uploading",
      },
      ...prev.slice(0, 4),
    ]);

    const updateItem = (patch: Partial<UploadItem>) => {
      setUploads((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item))
      );
    };

    try {
      const contentType = file.type || "application/octet-stream";
      const presignRes = await fetch("/api/files/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType,
          size: file.size,
          isPublic,
          customSlug: slugOverride,
        }),
      });
      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presignData.error || "Could not prepare upload.");
      }

      let savedFile: SerializedFile | null = null;

      try {
        await putWithProgress(
          presignData.uploadUrl,
          file,
          contentType,
          (pct) => updateItem({ progress: pct })
        );

        const completeRes = await fetch("/api/files/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            r2Key: presignData.r2Key,
            slug: presignData.slug,
            filename: presignData.filename,
            mimeType: contentType,
            size: file.size,
            isPublic,
          }),
        });
        const completeData = await completeRes.json();
        if (!completeRes.ok) {
          throw new Error(completeData.error || "Failed to finalize upload.");
        }
        savedFile = completeData.file;
      } catch (err) {
        // Fallback to server relay for files <= 25 MB if browser CORS on R2 isn't configured yet
        if (err instanceof Error && err.message === "CORS_OR_NETWORK_ERROR") {
          if (file.size > 25 * 1024 * 1024) {
            throw new Error(
              "Direct R2 upload blocked by CORS. Configure R2 CORS in Cloudflare (see Admin Panel -> Config) for files > 25 MB."
            );
          }
          const form = new FormData();
          form.append("file", file);
          form.append("isPublic", String(isPublic));
          if (slugOverride) form.append("customSlug", slugOverride);

          const relayRes = await fetch("/api/files/relay", {
            method: "POST",
            body: form,
          });
          const relayData = await relayRes.json();
          if (!relayRes.ok) {
            throw new Error(relayData.error || "Upload failed.");
          }
          savedFile = relayData.file;
        } else {
          throw err;
        }
      }

      if (savedFile) {
        setFiles((prev) => [savedFile!, ...prev]);
        setTotalBytes((prev) => prev + savedFile!.size);
        updateItem({ status: "done", progress: 100, slug: savedFile.slug });
      }
    } catch (err) {
      updateItem({
        status: "error",
        error: err instanceof Error ? err.message : "Upload failed.",
      });
    }
  }

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setBannerError("");
    const selected = Array.from(fileList);
    const slugForSingle = selected.length === 1 ? customSlug.trim() : "";
    if (selected.length === 1 && slugForSingle) {
      setCustomSlug("");
    }
    for (const file of selected) {
      await uploadSingleFile(file, slugForSingle, defaultPublic);
    }
    await refreshFiles();
  }

  async function copyLink(file: SerializedFile) {
    const url = `${origin}/${file.slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(file.id);
    setTimeout(() => {
      setCopiedId((cur) => (cur === file.id ? null : cur));
    }, 1500);
  }

  async function toggleVisibility(file: SerializedFile) {
    setBannerError("");
    const nextPublic = !file.isPublic;
    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, isPublic: nextPublic } : f))
    );

    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: nextPublic }),
    });
    if (!res.ok) {
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, isPublic: file.isPublic } : f))
      );
      const data = await res.json().catch(() => ({}));
      setBannerError(data.error || "Could not update visibility.");
    } else {
      window.dispatchEvent(new Event("rexon:storage-updated"));
    }
  }

  function startEdit(file: SerializedFile) {
    setEditingId(file.id);
    setEditFilename(file.filename);
    setEditSlug(file.slug);
    setEditError("");
  }

  async function saveEdit(fileId: string) {
    setEditError("");
    const res = await fetch(`/api/files/${fileId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: editFilename,
        slug: editSlug,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setEditError(data.error || "Could not update file.");
      return;
    }
    setFiles((prev) => prev.map((f) => (f.id === fileId ? data.file : f)));
    setEditingId(null);
  }

  async function deleteFile(file: SerializedFile) {
    setBannerError("");
    const res = await fetch(`/api/files/${file.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setBannerError(data.error || "Failed to delete file.");
      return;
    }
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    setTotalBytes((prev) => Math.max(0, prev - file.size));
    setConfirmDeleteId(null);
    window.dispatchEvent(new Event("rexon:storage-updated"));
  }

  return (
    <div className="w-full px-3 sm:px-5 py-4 sm:py-5 space-y-4 sm:space-y-5">
      {!r2Configured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-900/60 bg-amber-950/30 p-4 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <p className="font-semibold">Cloudflare R2 is not configured yet</p>
            <p className="text-amber-300/80 mt-0.5">
              Set <code className="font-mono">R2_ACCOUNT_ID</code>,{" "}
              <code className="font-mono">R2_ACCESS_KEY_ID</code>,{" "}
              <code className="font-mono">R2_SECRET_ACCESS_KEY</code>, and{" "}
              <code className="font-mono">R2_BUCKET_NAME</code> in your environment to enable uploads.
            </p>
          </div>
        </div>
      )}

      {bannerError && (
        <div className="flex items-center justify-between rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError("")}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Center: Upload Dropzone Card */}
        <section className="xl:col-span-5 xl:h-[calc(100vh-97px)] rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-white">Direct R2 Upload</h1>
              <p className="text-xs text-zinc-400">
                Upload straight to Cloudflare R2
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-zinc-400 truncate max-w-[220px]">
              {origin.replace(/^https?:\/\//, "")}/
              <span className="text-zinc-100">
                {customSlug.trim() || "••••••••••"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={customSlug}
              onChange={(e) => setCustomSlug(e.target.value)}
              placeholder="Optional custom slug"
              className="flex-1 min-w-[160px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-mono text-zinc-200 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
            />

            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setDefaultPublic(false)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  !defaultPublic
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Lock className="h-3 w-3" />
                Private
              </button>
              <button
                type="button"
                onClick={() => setDefaultPublic(true)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  defaultPublic
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-800/60"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Globe className="h-3 w-3" />
                Public
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex-1 min-h-[170px] sm:min-h-[220px] xl:min-h-[260px] cursor-pointer rounded-xl border border-dashed px-4 sm:px-6 py-6 sm:py-8 flex flex-col items-center justify-center text-center transition ${
              dragOver
                ? "border-zinc-300 bg-zinc-800/50"
                : "border-zinc-700/80 bg-zinc-950/60 hover:border-zinc-500 hover:bg-zinc-900/70"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 mb-3.5 shadow-inner">
              <UploadCloud className="h-5 w-5 text-zinc-200" />
            </div>
            <p className="text-sm font-semibold text-zinc-100">
              Drop files here to upload
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Default visibility:{" "}
              <span className="text-zinc-300 font-medium">
                {defaultPublic ? "Public" : "Private"}
              </span>
            </p>
            <span className="mt-4 inline-flex items-center rounded-lg border border-zinc-700/80 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200">
              Choose Files
            </span>
          </div>

          {uploads.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-2">
              {uploads.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium text-zinc-200">
                      {item.filename}
                    </span>
                    <span className="shrink-0 text-zinc-400">
                      {item.status === "uploading" && `${item.progress}%`}
                      {item.status === "done" && (
                        <span className="text-emerald-400 font-mono">
                          /{item.slug} ready
                        </span>
                      )}
                      {item.status === "error" && (
                        <span className="text-red-400">{item.error}</span>
                      )}
                    </span>
                  </div>
                  {item.status === "uploading" && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full bg-white transition-all duration-150"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 border-t border-zinc-800/80 pt-3.5 text-center text-[11px] text-zinc-500">
            <div className="rounded-lg bg-zinc-950/70 px-2 py-2 border border-zinc-800/60">
              <span className="block font-medium text-zinc-300">Direct PUT</span>
              Presigned R2
            </div>
            <div className="rounded-lg bg-zinc-950/70 px-2 py-2 border border-zinc-800/60">
              <span className="block font-medium text-zinc-300">Instant Toggle</span>
              Public / Private
            </div>
            <div className="rounded-lg bg-zinc-950/70 px-2 py-2 border border-zinc-800/60">
              <span className="block font-medium text-zinc-300">Short URL</span>
              Range Streaming
            </div>
          </div>
        </section>

        {/* Right: Files List Card */}
        <section className="xl:col-span-7 xl:h-[calc(100vh-97px)] rounded-2xl border border-zinc-800/80 bg-zinc-900/60 flex flex-col overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 border-b border-zinc-800/80 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <h2 className="text-sm font-semibold text-white">Your Files</h2>
            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] text-zinc-300">
              {files.length} {files.length === 1 ? "file" : "files"} ·{" "}
              {formatBytes(totalBytes)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or slug..."
                className="w-full sm:w-56 rounded-lg border border-zinc-800 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
              {(["all", "public", "private"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setVisibilityFilter(tab)}
                  className={`capitalize rounded-md px-2.5 py-1 transition ${
                    visibilityFilter === tab
                      ? "bg-zinc-800 text-white font-medium"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredFiles.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-14 text-center">
            <FileIcon className="mx-auto h-7 w-7 text-zinc-600 mb-2" />
            <p className="text-sm text-zinc-400">
              {files.length === 0
                ? "No files uploaded yet."
                : "No files match your filter."}
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
            {filteredFiles.map((file) => {
              const shortUrl = `${origin}/${file.slug}`;
              const isEditing = editingId === file.id;

              return (
                <div
                  key={file.id}
                  className="flex flex-col gap-3 px-5 py-3.5 hover:bg-zinc-900/80 transition 2xl:flex-row 2xl:items-center 2xl:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="space-y-2 max-w-xl">
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={editFilename}
                            onChange={(e) => setEditFilename(e.target.value)}
                            placeholder="Filename"
                            className="flex-1 min-w-[180px] rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white focus:outline-none"
                          />
                          <div className="flex items-center rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-mono">
                            <span className="text-zinc-500">/</span>
                            <input
                              type="text"
                              value={editSlug}
                              onChange={(e) => setEditSlug(e.target.value)}
                              className="w-32 bg-transparent text-white focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => saveEdit(file.id)}
                            className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                          >
                            Cancel
                          </button>
                        </div>
                        {editError && (
                          <p className="text-xs text-red-400">{editError}</p>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-zinc-100">
                            {file.filename}
                          </span>
                          <span className="shrink-0 rounded bg-zinc-800/80 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                            {formatBytes(file.size)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                          <span className="font-mono text-zinc-400 truncate max-w-xs sm:max-w-md">
                            {shortUrl}
                          </span>
                          <span>{file.mimeType}</span>
                          <span>{file.downloads} hits</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleVisibility(file)}
                      title="Toggle Public / Private"
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        file.isPublic
                          ? "border-emerald-800/70 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-950"
                          : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {file.isPublic ? (
                        <>
                          <Globe className="h-3.5 w-3.5" />
                          Public
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Private
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => copyLink(file)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      {copiedId === file.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>

                    <a
                      href={`/${file.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Open file directly"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>

                    <a
                      href={`/${file.slug}?download=1`}
                      title="Download file"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => startEdit(file)}
                      title="Rename or change slug"
                      className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId === file.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => deleteFile(file)}
                          className="rounded-lg bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-500"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(file.id)}
                        title="Delete file"
                        className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:border-red-900/70 hover:bg-red-950/40 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
