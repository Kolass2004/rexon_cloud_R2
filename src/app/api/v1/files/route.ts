import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, formatApiFile } from "@/lib/api-auth";
import { getAppUrl } from "@/lib/config";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized. Provide a valid API key via Authorization: Bearer <key> or X-API-Key." },
      { status: 401 }
    );
  }

  const visibility = (request.nextUrl.searchParams.get("visibility") || "all")
    .trim()
    .toLowerCase();
  if (!["all", "public", "private"].includes(visibility)) {
    return NextResponse.json(
      { error: 'Invalid visibility filter. Use "all", "public", or "private".' },
      { status: 400 }
    );
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() || "";
  const scopeAll =
    request.nextUrl.searchParams.get("scope") === "all" &&
    auth.user.role === Role.ADMIN;

  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || "50");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
    : 50;

  const rawOffset = Number(request.nextUrl.searchParams.get("offset") || "0");
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;

  const scopeFilter = scopeAll ? {} : { userId: auth.user.id };

  const where = {
    ...scopeFilter,
    ...(visibility === "public"
      ? { isPublic: true }
      : visibility === "private"
        ? { isPublic: false }
        : {}),
    ...(q
      ? {
          OR: [{ filename: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  const [files, filteredTotal, totalAgg, publicCount, privateCount] =
    await Promise.all([
      prisma.fileObject.findMany({
        where,
        ...(scopeAll
          ? {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            }
          : {}),
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.fileObject.count({ where }),
      prisma.fileObject.aggregate({
        where: scopeFilter,
        _sum: { size: true },
        _count: { _all: true },
      }),
      prisma.fileObject.count({
        where: { ...scopeFilter, isPublic: true },
      }),
      prisma.fileObject.count({
        where: { ...scopeFilter, isPublic: false },
      }),
    ]);

  const baseUrl = getAppUrl(request.nextUrl.origin);

  return NextResponse.json({
    files: files.map((f) => {
      const withOwner = f as typeof f & {
        user?: { id: string; name: string; email: string };
      };
      return formatApiFile(
        {
          ...f,
          ...(withOwner.user ? { owner: withOwner.user } : {}),
        },
        baseUrl
      );
    }),
    summary: {
      totalCount: totalAgg._count._all,
      publicCount,
      privateCount,
      totalBytes: Number(totalAgg._sum.size ?? 0),
    },
    pagination: {
      limit,
      offset,
      matchedCount: filteredTotal,
      hasMore: offset + files.length < filteredTotal,
    },
  });
}

