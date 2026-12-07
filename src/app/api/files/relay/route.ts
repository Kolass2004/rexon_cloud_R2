import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isR2Configured, sanitizeFilename } from "@/lib/config";
import { serializeFile } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { uploadBufferToR2 } from "@/lib/r2";
import { allocateUniqueSlug } from "@/lib/slugs";

const MAX_RELAY_BYTES = 25 * 1024 * 1024; // 25 MB
export const maxDuration = 60;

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

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File field is required." }, { status: 400 });
  }

  if (file.size > MAX_RELAY_BYTES) {
    return NextResponse.json(
      {
        error:
          "Server-relayed fallback is limited to 25 MB. Enable CORS on your R2 bucket for direct uploads of larger files.",
      },
      { status: 413 }
    );
  }

  const isPublic = formData.get("isPublic") === "true";
  const customSlug = String(formData.get("customSlug") || "").trim();

  const slugResult = await allocateUniqueSlug(customSlug);
  if (!slugResult.ok) {
    return NextResponse.json({ error: slugResult.error }, { status: slugResult.status });
  }

  const safeName = sanitizeFilename(file.name);
  const r2Key = `uploads/${user.id}/${randomUUID()}-${safeName}`;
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
      filename: (file.name || "file").slice(0, 255),
      mimeType,
      size: BigInt(buffer.byteLength),
      isPublic,
      userId: user.id,
    },
  });

  return NextResponse.json({ file: serializeFile(created) }, { status: 201 });
}

