import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import {
  authenticateRequest,
  formatApiFile,
  parseVisibilityFlag,
} from "@/lib/api-auth";
import { getAppUrl, validateCustomSlug } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { deleteR2Object } from "@/lib/r2";

async function findAuthorizedFile(idOrSlug: string, userId: string, role: Role) {
  const file = await prisma.fileObject.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
  });

  if (!file) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "File not found." }, { status: 404 }),
    };
  }

  if (file.userId !== userId && role !== Role.ADMIN) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 }),
    };
  }

  return { ok: true as const, file };
}

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/v1/files/[id]">
) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  const found = await findAuthorizedFile(id, auth.user.id, auth.user.role);
  if (!found.ok) return found.response;

  const baseUrl = getAppUrl(request.nextUrl.origin);
  return NextResponse.json({ file: formatApiFile(found.file, baseUrl) });
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/v1/files/[id]">
) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  const found = await findAuthorizedFile(id, auth.user.id, auth.user.role);
  if (!found.ok) return found.response;

  const existing = found.file;
  const body = await request.json().catch(() => null);
  const updates: {
    isPublic?: boolean;
    filename?: string;
    slug?: string;
  } = {};

  if (body?.visibility !== undefined || body?.isPublic !== undefined) {
    const visResult = parseVisibilityFlag({
      visibility: body?.visibility,
      isPublic: body?.isPublic,
      defaultPublic: existing.isPublic,
    });
    if (!visResult.ok) {
      return NextResponse.json({ error: visResult.error }, { status: 400 });
    }
    updates.isPublic = visResult.isPublic;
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
    where: { id: existing.id },
    data: updates,
  });

  const baseUrl = getAppUrl(request.nextUrl.origin);
  return NextResponse.json({ file: formatApiFile(updated, baseUrl) });
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext<"/api/v1/files/[id]">
) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  const found = await findAuthorizedFile(id, auth.user.id, auth.user.role);
  if (!found.ok) return found.response;

  try {
    await deleteR2Object(found.file.r2Key);
  } catch (err) {
    console.warn("R2 delete warning during API DELETE:", err);
  }

  await prisma.fileObject.delete({ where: { id: found.file.id } });
  return NextResponse.json({ ok: true, id: found.file.id, slug: found.file.slug });
}

