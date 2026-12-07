import type { FileObject } from "@prisma/client";

export type StorageCategoryStat = {
  count: number;
  bytes: number;
};

export type UserFilesBreakdown = {
  userFiles: number;
  userBytes: number;
  userPublic: number;
  userPrivate: number;
  userDownloads: number;
  categories: {
    images: StorageCategoryStat;
    media: StorageCategoryStat;
    docs: StorageCategoryStat;
    other: StorageCategoryStat;
  };
  latestFile: { filename: string; slug: string; size: number } | null;
  largestFile: { filename: string; slug: string; size: number } | null;
};

export type SerializedFile = {
  id: string;
  slug: string;
  filename: string;
  mimeType: string;
  size: number;
  isPublic: boolean;
  downloads: number;
  userId: string;
  createdAt: string;
  updatedAt: string;
  owner?: {
    id: string;
    name: string;
    email: string;
  };
};

export function serializeFile(
  file: FileObject & { owner?: { id: string; name: string; email: string } }
): SerializedFile {
  return {
    id: file.id,
    slug: file.slug,
    filename: file.filename,
    mimeType: file.mimeType,
    size: Number(file.size),
    isPublic: file.isPublic,
    downloads: file.downloads,
    userId: file.userId,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
    ...(file.owner ? { owner: file.owner } : {}),
  };
}

export function computeUserFilesBreakdown(
  files: Array<{
    filename: string;
    slug: string;
    mimeType: string;
    size: number | bigint;
    isPublic: boolean;
    downloads: number;
  }>
): UserFilesBreakdown {
  let userBytes = 0;
  let userPublic = 0;
  let userDownloads = 0;

  const categories = {
    images: { count: 0, bytes: 0 },
    media: { count: 0, bytes: 0 },
    docs: { count: 0, bytes: 0 },
    other: { count: 0, bytes: 0 },
  };

  let largest: { filename: string; slug: string; size: number } | null = null;

  for (const file of files) {
    const size = Number(file.size);
    userBytes += size;
    if (file.isPublic) userPublic += 1;
    userDownloads += file.downloads;

    if (!largest || size > largest.size) {
      largest = { filename: file.filename, slug: file.slug, size };
    }

    const mime = file.mimeType.toLowerCase();
    if (mime.startsWith("image/")) {
      categories.images.count += 1;
      categories.images.bytes += size;
    } else if (mime.startsWith("video/") || mime.startsWith("audio/")) {
      categories.media.count += 1;
      categories.media.bytes += size;
    } else if (
      mime.startsWith("text/") ||
      mime.includes("pdf") ||
      mime.includes("document") ||
      mime.includes("sheet") ||
      mime.includes("presentation") ||
      mime.includes("json")
    ) {
      categories.docs.count += 1;
      categories.docs.bytes += size;
    } else {
      categories.other.count += 1;
      categories.other.bytes += size;
    }
  }

  const newest = files[0] ?? null;

  return {
    userFiles: files.length,
    userBytes,
    userPublic,
    userPrivate: Math.max(0, files.length - userPublic),
    userDownloads,
    categories,
    latestFile: newest
      ? {
          filename: newest.filename,
          slug: newest.slug,
          size: Number(newest.size),
        }
      : null,
    largestFile: largest,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
