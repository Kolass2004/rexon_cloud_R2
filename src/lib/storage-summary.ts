import type { StorageSummary } from "@/components/SideInfoRail";
import { getServeMode, isR2Configured } from "./config";
import { computeUserFilesBreakdown } from "./format";
import { prisma } from "./prisma";

export function buildStorageSummary(params: {
  userFilesList: Array<{
    filename: string;
    slug: string;
    mimeType: string;
    size: number | bigint;
    isPublic: boolean;
    downloads: number;
  }>;
  bucketFiles: number;
  bucketBytes: number;
  bucketDownloads: number;
}): StorageSummary {
  const quotaGb = Number(process.env.R2_QUOTA_GB || "10");
  const quotaBytes =
    (Number.isFinite(quotaGb) && quotaGb > 0 ? quotaGb : 10) * 1024 ** 3;

  const breakdown = computeUserFilesBreakdown(params.userFilesList);
  const availableBytes = Math.max(0, quotaBytes - params.bucketBytes);

  return {
    ...breakdown,
    bucketFiles: params.bucketFiles,
    bucketBytes: params.bucketBytes,
    bucketDownloads: params.bucketDownloads,
    quotaBytes,
    availableBytes,
    bucketName: process.env.R2_BUCKET_NAME?.trim() || "unconfigured",
    serveMode: getServeMode(),
    r2Configured: isR2Configured(),
  };
}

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

  return buildStorageSummary({
    userFilesList,
    bucketFiles: bucketAgg._count._all,
    bucketBytes: Number(bucketAgg._sum.size ?? 0),
    bucketDownloads: bucketAgg._sum.downloads ?? 0,
  });
}
