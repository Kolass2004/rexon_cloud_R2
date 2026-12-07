import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { getServeMode, isR2Configured } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import {
  createPresignedDownloadUrl,
  getR2ObjectStream,
  headR2Object,
} from "@/lib/r2";

export const maxDuration = 60;

function wantsHtml(request: NextRequest): boolean {
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

function htmlStatusPage(status: number, title: string, message: string) {
  return new Response(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${status} — ${title} | Rexon Cloud</title>
    <style>
      body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #09090b; color: #fafafa; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
      .card { max-width: 420px; width: 100%; border: 1px solid #27272a; background: #18181b; border-radius: 14px; padding: 28px; }
      .code { font-size: 12px; font-weight: 600; letter-spacing: 0.08em; color: #a1a1aa; text-transform: uppercase; }
      h1 { font-size: 20px; margin: 8px 0 8px; }
      p { font-size: 14px; line-height: 1.5; color: #a1a1aa; margin: 0 0 20px; }
      a { display: inline-block; font-size: 13px; font-weight: 500; color: #09090b; background: #fafafa; padding: 8px 14px; border-radius: 8px; text-decoration: none; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="code">HTTP ${status}</div>
      <h1>${title}</h1>
      <p>${message}</p>
      <a href="/dashboard">Go to Rexon Cloud</a>
    </div>
  </body>
</html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}

function buildContentDisposition(filename: string, inline: boolean): string {
  const mode = inline ? "inline" : "attachment";
  const asciiFallback = filename.replace(/[^\x20-\x7E]+/g, "_").replaceAll('"', "");
  const encoded = encodeURIComponent(filename);
  return `${mode}; filename="${asciiFallback || "file"}"; filename*=UTF-8''${encoded}`;
}

async function authorizeFileAccess(request: NextRequest, slug: string) {
  const file = await prisma.fileObject.findUnique({ where: { slug } });
  if (!file) {
    return {
      ok: false as const,
      response: wantsHtml(request)
        ? htmlStatusPage(404, "File not found", "This link does not exist or has been removed.")
        : NextResponse.json({ error: "File not found" }, { status: 404 }),
    };
  }

  if (!file.isPublic) {
    const auth = await authenticateRequest(request);
    const user = auth?.user ?? null;
    if (!user) {
      if (wantsHtml(request)) {
        const loginUrl = new URL("/login", request.nextUrl.origin);
        loginUrl.searchParams.set("next", `/${slug}`);
        return { ok: false as const, response: NextResponse.redirect(loginUrl, 302) };
      }
      return {
        ok: false as const,
        response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
      };
    }

    if (user.id !== file.userId && user.role !== Role.ADMIN) {
      return {
        ok: false as const,
        response: wantsHtml(request)
          ? htmlStatusPage(403, "Private file", "You do not have permission to access this file.")
          : NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      };
    }
  }

  if (!isR2Configured()) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Storage backend is not configured." },
        { status: 503 }
      ),
    };
  }

  return { ok: true as const, file };
}

export async function HEAD(
  request: NextRequest,
  context: RouteContext<"/[slug]">
) {
  const { slug } = await context.params;
  const auth = await authorizeFileAccess(request, slug);
  if (!auth.ok) return auth.response;

  const { file } = auth;
  const inline = request.nextUrl.searchParams.get("download") !== "1";

  try {
    const head = await headR2Object(file.r2Key);
    const headers = new Headers();
    headers.set("Content-Type", file.mimeType || head.ContentType || "application/octet-stream");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Disposition", buildContentDisposition(file.filename, inline));
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Cache-Control",
      file.isPublic ? "public, max-age=3600, s-maxage=3600" : "private, no-store"
    );
    if (typeof head.ContentLength === "number") {
      headers.set("Content-Length", String(head.ContentLength));
    }
    if (head.ETag) {
      headers.set("ETag", head.ETag);
    }

    return new Response(null, { status: 200, headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export async function GET(
  request: NextRequest,
  context: RouteContext<"/[slug]">
) {
  const { slug } = await context.params;
  const auth = await authorizeFileAccess(request, slug);
  if (!auth.ok) return auth.response;

  const { file } = auth;
  const inline = request.nextUrl.searchParams.get("download") !== "1";
  const range = request.headers.get("range");

  if (!range || range.startsWith("bytes=0-")) {
    prisma.fileObject
      .update({
        where: { id: file.id },
        data: { downloads: { increment: 1 } },
      })
      .catch(() => {});
  }

  if (getServeMode() === "redirect") {
    const presignedUrl = await createPresignedDownloadUrl({
      key: file.r2Key,
      filename: file.filename,
      inline,
    });
    const res = NextResponse.redirect(presignedUrl, 302);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  try {
    const obj = await getR2ObjectStream({ key: file.r2Key, range });
    if (!obj.Body) {
      return NextResponse.json({ error: "File body missing in storage." }, { status: 404 });
    }

    const webStream = obj.Body.transformToWebStream();
    const headers = new Headers();
    headers.set("Content-Type", file.mimeType || obj.ContentType || "application/octet-stream");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Disposition", buildContentDisposition(file.filename, inline));
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Cache-Control",
      file.isPublic ? "public, max-age=3600, s-maxage=3600" : "private, no-store"
    );

    if (typeof obj.ContentLength === "number") {
      headers.set("Content-Length", String(obj.ContentLength));
    }
    if (obj.ContentRange) {
      headers.set("Content-Range", obj.ContentRange);
    }
    if (obj.ETag) {
      headers.set("ETag", obj.ETag);
    }

    return new Response(webStream, {
      status: obj.ContentRange ? 206 : 200,
      headers,
    });
  } catch (err) {
    console.error("Failed serving R2 object:", err);
    return wantsHtml(request)
      ? htmlStatusPage(404, "Object unavailable", "The file could not be retrieved from Cloudflare R2.")
      : NextResponse.json({ error: "Object not found in storage" }, { status: 404 });
  }
}

