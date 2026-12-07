import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isR2Configured, sanitizeFilename } from "@/lib/config";
import { createPresignedUploadUrl } from "@/lib/r2";
import { allocateUniqueSlug } from "@/lib/slugs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 credentials are not configured on this server." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const rawFilename =
    typeof body?.filename === "string" ? body.filename.trim() : "";
  const contentType =
    typeof body?.contentType === "string" && body.contentType.trim()
      ? body.contentType.trim()
      : "application/octet-stream";
  const size = typeof body?.size === "number" ? body.size : Number(body?.size || 0);
  const isPublic = Boolean(body?.isPublic);
  const customSlug =
    typeof body?.customSlug === "string" ? body.customSlug.trim() : "";

  if (!rawFilename) {
    return NextResponse.json({ error: "Filename is required." }, { status: 400 });
  }
  if (!Number.isFinite(size) || size < 0) {
    return NextResponse.json({ error: "Invalid file size." }, { status: 400 });
  }

  const slugResult = await allocateUniqueSlug(customSlug);
  if (!slugResult.ok) {
    return NextResponse.json({ error: slugResult.error }, { status: slugResult.status });
  }

  const safeName = sanitizeFilename(rawFilename);
  const r2Key = `uploads/${user.id}/${randomUUID()}-${safeName}`;
  const uploadUrl = await createPresignedUploadUrl({
    key: r2Key,
    contentType,
  });

  return NextResponse.json({
    uploadUrl,
    r2Key,
    slug: slugResult.slug,
    filename: rawFilename.slice(0, 255),
    contentType,
    size,
    isPublic,
  });
}

