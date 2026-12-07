import { NextRequest, NextResponse } from "next/server";
import { generateOpaqueToken, getCurrentUser, hashToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const keys = await prisma.apiKey.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    keys: keys.map((k) => ({
      ...k,
      lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
      expiresAt: k.expiresAt ? k.expiresAt.toISOString() : null,
      createdAt: k.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const expiresInDays =
    typeof body?.expiresInDays === "number" && body.expiresInDays > 0
      ? Math.min(3650, Math.floor(body.expiresInDays))
      : null;

  if (!name || name.length > 80) {
    return NextResponse.json(
      { error: "Key name is required (1–80 characters)." },
      { status: 400 }
    );
  }

  const rawKey = `rc_live_${generateOpaqueToken(24)}`;
  const keyHash = hashToken(rawKey);
  const keyPrefix = rawKey.slice(0, 16);
  const expiresAt = expiresInDays
    ? new Date(Date.now() + expiresInDays * 86400 * 1000)
    : null;

  const created = await prisma.apiKey.create({
    data: {
      name,
      keyPrefix,
      keyHash,
      userId: user.id,
      expiresAt,
    },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      apiKey: rawKey,
      key: {
        ...created,
        lastUsedAt: null,
        expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}

