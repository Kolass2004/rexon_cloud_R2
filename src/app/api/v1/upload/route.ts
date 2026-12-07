import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  authenticateRequest,
  formatApiFile,
  parseVisibilityFlag,
} from "@/lib/api-auth";
import { getAppUrl, isR2Configured, sanitizeFilename } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { uploadBufferToR2 } from "@/lib/r2";
import { allocateUniqueSlug } from "@/lib/slugs";

const MAX_DIRECT_API_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized. Provide a valid API key via Authorization: Bearer <key> or X-API-Key." },
      { status: 401 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 storage is not configured on this server." },
      { status: 503 }
    );
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Expected multipart/form-data body with a 'file' field." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing 'file' field in multipart/form-data." },
      { status: 400 }
    );
  }

  if (file.size > MAX_DIRECT_API_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        error:
          "File exceeds 100 MB single-request limit. Use POST /api/v1/upload/presign for larger files.",
      },
      { status: 413 }
    );
  }

  const visResult = parseVisibilityFlag({
    visibility: formData.get("visibility"),
    isPublic: formData.get("isPublic"),
    defaultPublic: false,
  });
  if (!visResult.ok) {
    return NextResponse.json({ error: visResult.error }, { status: 400 });
  }

  const rawSlug =
    String(formData.get("slug") || formData.get("customSlug") || "").trim();
  const slugResult = await allocateUniqueSlug(rawSlug);
  if (!slugResult.ok) {
    return NextResponse.json(
      { error: slugResult.error },
      { status: slugResult.status }
    );
  }

  const requestedFilename = String(formData.get("filename") || "").trim();
  const finalFilename = (requestedFilename || file.name || "file").slice(0, 255);
  const safeName = sanitizeFilename(finalFilename);
  const r2Key = `uploads/${auth.user.id}/${randomUUID()}-${safeName}`;
  const mimeType = file.type || "application/octet-stream";
  const buffer = new Uint8Array(await file.arrayBuffer());

  await uploadBufferToR2({
    key: r2Key,
    body: buffer,
    contentType: mimeType,
  });

  const created = await prisma.fileObject.create({
    data: {
      slug: slugResult.slug,
      r2Key,
      filename: finalFilename,
      mimeType,
      size: BigInt(buffer.byteLength),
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

