import type { FileObject } from "@prisma/client";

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

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

