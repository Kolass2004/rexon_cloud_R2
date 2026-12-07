import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() || "";

  const files = await prisma.fileObject.findMany({
    where: q
      ? {
          OR: [
            { filename: { contains: q } },
            { slug: { contains: q } },
            { user: { email: { contains: q } } },
          ],
        }
      : undefined,
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 250,
  });

  return NextResponse.json({
    files: files.map((f) =>
      serializeFile({
        ...f,
        owner: f.user,
      })
    ),
  });
}

