import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() || "";
  const visibility = request.nextUrl.searchParams.get("visibility") || "all";

  const files = await prisma.fileObject.findMany({
    where: {
      userId: user.id,
      ...(visibility === "public"
        ? { isPublic: true }
        : visibility === "private"
          ? { isPublic: false }
          : {}),
      ...(q
        ? {
            OR: [
              { filename: { contains: q } },
              { slug: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  const totals = await prisma.fileObject.aggregate({
    where: { userId: user.id },
    _sum: { size: true },
    _count: { _all: true },
  });

  return NextResponse.json({
    files: files.map((f) => serializeFile(f)),
    totalCount: totals._count._all,
    totalBytes: Number(totals._sum.size ?? 0),
  });
}

