import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { validateCustomSlug } from "@/lib/config";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { deleteR2Object } from "@/lib/r2";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/files/[id]">
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.fileObject.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  if (existing.userId !== user.id && user.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const updates: {
    isPublic?: boolean;
    filename?: string;
    slug?: string;
  } = {};

  if (typeof body?.isPublic === "boolean") {
    updates.isPublic = body.isPublic;
  }

  if (typeof body?.filename === "string" && body.filename.trim()) {
    updates.filename = body.filename.trim().slice(0, 255);
  }

  if (typeof body?.slug === "string" && body.slug.trim() !== existing.slug) {
    const validated = validateCustomSlug(body.slug);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const conflict = await prisma.fileObject.findUnique({
      where: { slug: validated.slug },
      select: { id: true },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "That link slug is already in use." },
        { status: 409 }
      );
    }
    updates.slug = validated.slug;
  }

  const updated = await prisma.fileObject.update({
    where: { id },
    data: updates,
  });

  return NextResponse.json({ file: serializeFile(updated) });
}

export async function DELETE(
  _request: NextRequest,
  context: RouteContext<"/api/files/[id]">
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.fileObject.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  if (existing.userId !== user.id && user.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await deleteR2Object(existing.r2Key);
  } catch (err) {
    console.warn("R2 delete warning (proceeding with DB cleanup):", err);
  }

  await prisma.fileObject.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}

