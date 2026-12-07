import { Role } from "@prisma/client";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminClient } from "@/components/AdminClient";
import { Navbar } from "@/components/Navbar";
import { SideInfoRail } from "@/components/SideInfoRail";
import { getCurrentUser } from "@/lib/auth";
import {
  getAppUrl,
  getServeMode,
  isGmailConfigured,
  isR2Configured,
} from "@/lib/config";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getStorageSummary } from "@/lib/storage-summary";

async function AdminContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== Role.ADMIN) {
    redirect("/dashboard");
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
  const fallbackOrigin = host ? `${proto}://${host}` : undefined;

  const [users, files, fileAgg, publicCount, privateCount, groupedByUser, storageSummary] =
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
      prisma.fileObject.findMany({
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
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
      getStorageSummary(user.id),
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

  return (
    <>
      <Navbar user={user} initialStorage={storageSummary} />
      <SideInfoRail initialStorage={storageSummary} />
      <main className="flex-1 lg:pl-[276px]">
        <AdminClient
          currentUserId={user.id}
          initialStats={{
            totalUsers: users.length,
            activeUsers: users.filter((u) => u.isActive).length,
            totalFiles: fileAgg._count._all,
            publicFiles: publicCount,
            privateFiles: privateCount,
            totalBytes: Number(fileAgg._sum.size ?? 0),
            totalDownloads: fileAgg._sum.downloads ?? 0,
          }}
          initialDiagnostics={{
            r2Configured: isR2Configured(),
            gmailConfigured: isGmailConfigured(),
            serveMode: getServeMode(),
            appUrl: getAppUrl(fallbackOrigin),
          }}
          initialUsers={users.map((u) => {
            const usage = usageMap.get(u.id) ?? { fileCount: 0, totalBytes: 0 };
            return {
              ...u,
              createdAt: u.createdAt.toISOString(),
              fileCount: usage.fileCount,
              totalBytes: usage.totalBytes,
            };
          })}
          initialFiles={files.map((f) =>
            serializeFile({
              ...f,
              owner: f.user,
            })
          )}
        />
      </main>
    </>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 p-8 text-center text-xs text-zinc-500">
          Loading admin panel...
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
