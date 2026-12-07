import { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getAppUrl,
  getServeMode,
  isGmailConfigured,
  isR2Configured,
} from "@/lib/config";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [users, fileAgg, publicCount, privateCount, groupedByUser] =
    await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.fileObject.aggregate({
        _sum: { size: true, downloads: true },
        _count: { _all: true },
      }),
      prisma.fileObject.count({ where: { isPublic: true } }),
      prisma.fileObject.count({ where: { isPublic: false } }),
      prisma.fileObject.groupBy({
        by: ["userId"],
        _count: { _all: true },
        _sum: { size: true },
      }),
    ]);

  const usageMap = new Map(
    groupedByUser.map((row) => [
      row.userId,
      {
        fileCount: row._count._all,
        totalBytes: Number(row._sum.size ?? 0),
      },
    ])
  );

  return NextResponse.json({
    stats: {
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.isActive).length,
      totalFiles: fileAgg._count._all,
      publicFiles: publicCount,
      privateFiles: privateCount,
      totalBytes: Number(fileAgg._sum.size ?? 0),
      totalDownloads: fileAgg._sum.downloads ?? 0,
    },
    diagnostics: {
      r2Configured: isR2Configured(),
      gmailConfigured: isGmailConfigured(),
      serveMode: getServeMode(),
      appUrl: getAppUrl(),
    },
    users: users.map((u) => {
      const usage = usageMap.get(u.id) ?? { fileCount: 0, totalBytes: 0 };
      return {
        ...u,
        createdAt: u.createdAt.toISOString(),
        fileCount: usage.fileCount,
        totalBytes: usage.totalBytes,
      };
    }),
  });
}

