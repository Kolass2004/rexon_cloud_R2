import type { StorageSummary } from "@/components/SideInfoRail";
import { getServeMode, isR2Configured } from "./config";
import { prisma } from "./prisma";

export async function getStorageSummary(userId: string): Promise<StorageSummary> {
  const [userFilesList, bucketAgg] = await Promise.all([
    prisma.fileObject.findMany({
      where: { userId },
      select: {
        filename: true,
        slug: true,
        mimeType: true,
        size: true,
        isPublic: true,
        downloads: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.fileObject.aggregate({
      _sum: { size: true, downloads: true },
      _count: { _all: true },
    }),
  ]);

  const quotaGb = Number(process.env.R2_QUOTA_GB || "10");
  const quotaBytes =
    (Number.isFinite(quotaGb) && quotaGb > 0 ? quotaGb : 10) * 1024 ** 3;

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

  for (const file of userFilesList) {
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

  const bucketBytes = Number(bucketAgg._sum.size ?? 0);
  const availableBytes = Math.max(0, quotaBytes - bucketBytes);
  const newest = userFilesList[0] ?? null;

  return {
    userFiles: userFilesList.length,
    userBytes,
    userPublic,
    userPrivate: Math.max(0, userFilesList.length - userPublic),
    userDownloads,
    bucketFiles: bucketAgg._count._all,
    bucketBytes,
    bucketDownloads: bucketAgg._sum.downloads ?? 0,
    quotaBytes,
    availableBytes,
    bucketName: process.env.R2_BUCKET_NAME?.trim() || "unconfigured",
    serveMode: getServeMode(),
    r2Configured: isR2Configured(),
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
