import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { Navbar } from "@/components/Navbar";
import { SideInfoRail } from "@/components/SideInfoRail";
import { getCurrentUser } from "@/lib/auth";
import { getAppUrl, isR2Configured } from "@/lib/config";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { buildStorageSummary } from "@/lib/storage-summary";

async function DashboardContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
  const fallbackOrigin = host ? `${proto}://${host}` : undefined;

  const [files, bucketAgg] = await Promise.all([
    prisma.fileObject.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.fileObject.aggregate({
      _sum: { size: true, downloads: true },
      _count: { _all: true },
    }),
  ]);

  const storageSummary = buildStorageSummary({
    userFilesList: files,
    bucketFiles: bucketAgg._count._all,
    bucketBytes: Number(bucketAgg._sum.size ?? 0),
    bucketDownloads: bucketAgg._sum.downloads ?? 0,
  });

  return (
    <>
      <Navbar user={user} initialStorage={storageSummary} />
      <SideInfoRail initialStorage={storageSummary} />
      <main className="flex-1 lg:pl-[276px]">
        <DashboardClient
          initialFiles={files.map((f) => serializeFile(f))}
          initialTotalBytes={storageSummary.userBytes}
          r2Configured={isR2Configured()}
          appUrl={getAppUrl(fallbackOrigin)}
        />
      </main>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 p-8 text-center text-xs text-zinc-500">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
