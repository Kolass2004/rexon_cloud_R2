import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { validateCustomSlug } from "@/lib/config";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { headR2Object } from "@/lib/r2";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const r2Key = typeof body?.r2Key === "string" ? body.r2Key : "";
  const slugInput = typeof body?.slug === "string" ? body.slug.trim() : "";
  const filename = typeof body?.filename === "string" ? body.filename.trim() : "";
  const mimeType =
    typeof body?.mimeType === "string" && body.mimeType.trim()
      ? body.mimeType.trim()
      : "application/octet-stream";
  const clientSize = Number(body?.size || 0);
  const isPublic = Boolean(body?.isPublic);

  if (!r2Key.startsWith(`uploads/${user.id}/`)) {
    return NextResponse.json({ error: "Invalid upload key." }, { status: 403 });
  }

  const validatedSlug = validateCustomSlug(slugInput);
  if (!validatedSlug.ok) {
    return NextResponse.json({ error: validatedSlug.error }, { status: 400 });
  }

  if (!filename) {
    return NextResponse.json({ error: "Filename is required." }, { status: 400 });
  }

  let actualSize = Number.isFinite(clientSize) && clientSize >= 0 ? clientSize : 0;
  try {
    const head = await headR2Object(r2Key);
    if (typeof head.ContentLength === "number") {
      actualSize = head.ContentLength;
    }
  } catch {
    return NextResponse.json(
      { error: "File upload could not be verified in Cloudflare R2." },
      { status: 400 }
    );
  }

  const conflict = await prisma.fileObject.findUnique({
    where: { slug: validatedSlug.slug },
    select: { id: true },
  });
  if (conflict) {
    return NextResponse.json(
      { error: "Slug was claimed while uploading. Please try again." },
      { status: 409 }
    );
  }

  const created = await prisma.fileObject.create({
    data: {
      slug: validatedSlug.slug,
      r2Key,
      filename: filename.slice(0, 255),
      mimeType,
      size: BigInt(actualSize),
      isPublic,
      userId: user.id,
    },
  });

  return NextResponse.json({ file: serializeFile(created) }, { status: 201 });
}

