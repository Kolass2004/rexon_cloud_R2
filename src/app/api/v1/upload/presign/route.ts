import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, parseVisibilityFlag } from "@/lib/api-auth";
import { getAppUrl, isR2Configured, sanitizeFilename } from "@/lib/config";
import { createPresignedUploadUrl } from "@/lib/r2";
import { allocateUniqueSlug } from "@/lib/slugs";

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized. Provide a valid API key." },
      { status: 401 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 storage is not configured on this server." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const filename =
    typeof body?.filename === "string" ? body.filename.trim() : "";
  const contentType =
    typeof body?.contentType === "string" && body.contentType.trim()
      ? body.contentType.trim()
      : "application/octet-stream";
  const size = typeof body?.size === "number" ? body.size : Number(body?.size || 0);

  if (!filename) {
    return NextResponse.json({ error: "filename is required." }, { status: 400 });
  }
  if (!Number.isFinite(size) || size < 0) {
    return NextResponse.json({ error: "Invalid size." }, { status: 400 });
  }

  const visResult = parseVisibilityFlag({
    visibility: body?.visibility,
    isPublic: body?.isPublic,
    defaultPublic: false,
  });
  if (!visResult.ok) {
    return NextResponse.json({ error: visResult.error }, { status: 400 });
  }

  const rawSlug =
    typeof body?.slug === "string"
      ? body.slug.trim()
      : typeof body?.customSlug === "string"
        ? body.customSlug.trim()
        : "";
  const slugResult = await allocateUniqueSlug(rawSlug);
  if (!slugResult.ok) {
    return NextResponse.json(
      { error: slugResult.error },
      { status: slugResult.status }
    );
  }

  const safeName = sanitizeFilename(filename);
  const r2Key = `uploads/${auth.user.id}/${randomUUID()}-${safeName}`;
  const uploadUrl = await createPresignedUploadUrl({
    key: r2Key,
    contentType,
  });

  const baseUrl = getAppUrl(request.nextUrl.origin);

  return NextResponse.json({
    uploadUrl,
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    r2Key,
    slug: slugResult.slug,
    filename: filename.slice(0, 255),
    contentType,
    size,
    isPublic: visResult.isPublic,
    visibility: visResult.isPublic ? "public" : "private",
    completeEndpoint: `${baseUrl}/api/v1/upload/complete`,
  });
}

