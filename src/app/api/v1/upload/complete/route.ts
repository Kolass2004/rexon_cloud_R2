import { NextRequest, NextResponse } from "next/server";
import {
  authenticateRequest,
  formatApiFile,
  parseVisibilityFlag,
} from "@/lib/api-auth";
import { getAppUrl, validateCustomSlug } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { headR2Object } from "@/lib/r2";

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized. Provide a valid API key." },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const r2Key = typeof body?.r2Key === "string" ? body.r2Key : "";
  const slugInput = typeof body?.slug === "string" ? body.slug.trim() : "";
  const filename = typeof body?.filename === "string" ? body.filename.trim() : "";
  const mimeType =
    typeof body?.mimeType === "string" && body.mimeType.trim()
      ? body.mimeType.trim()
      : typeof body?.contentType === "string" && body.contentType.trim()
        ? body.contentType.trim()
        : "application/octet-stream";
  const clientSize = Number(body?.size || 0);

  if (!r2Key.startsWith(`uploads/${auth.user.id}/`)) {
    return NextResponse.json({ error: "Invalid r2Key." }, { status: 403 });
  }

  const validatedSlug = validateCustomSlug(slugInput);
  if (!validatedSlug.ok) {
    return NextResponse.json({ error: validatedSlug.error }, { status: 400 });
  }

  if (!filename) {
    return NextResponse.json({ error: "filename is required." }, { status: 400 });
  }

  const visResult = parseVisibilityFlag({
    visibility: body?.visibility,
    isPublic: body?.isPublic,
    defaultPublic: false,
  });
  if (!visResult.ok) {
    return NextResponse.json({ error: visResult.error }, { status: 400 });
  }

  let actualSize = Number.isFinite(clientSize) && clientSize >= 0 ? clientSize : 0;
  try {
    const head = await headR2Object(r2Key);
    if (typeof head.ContentLength === "number") {
      actualSize = head.ContentLength;
    }
  } catch {
    return NextResponse.json(
      { error: "Uploaded object was not found in Cloudflare R2." },
      { status: 400 }
    );
  }

  const conflict = await prisma.fileObject.findUnique({
    where: { slug: validatedSlug.slug },
    select: { id: true },
  });
  if (conflict) {
    return NextResponse.json(
      { error: "Slug is already in use." },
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
      isPublic: visResult.isPublic,
      userId: auth.user.id,
    },
  });

  const baseUrl = getAppUrl(request.nextUrl.origin);

  return NextResponse.json(
    { file: formatApiFile(created, baseUrl) },
    { status: 201 }
  );
}

