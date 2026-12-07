import type { FileObject } from "@prisma/client";
import type { NextRequest } from "next/server";
import { getCurrentUser, hashToken, type SessionUser } from "./auth";
import { prisma } from "./prisma";

export type AuthResult =
  | { user: SessionUser; method: "api_key"; apiKeyId: string }
  | { user: SessionUser; method: "session" }
  | null;

export function extractRawApiKey(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const xApiKey = request.headers.get("x-api-key")?.trim();
  if (xApiKey) return xApiKey;

  return null;
}

export async function authenticateRequest(
  request: NextRequest
): Promise<AuthResult> {
  const rawKey = extractRawApiKey(request);
  if (rawKey) {
    const keyHash = hashToken(rawKey);
    const record = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!record) return null;
    if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
      return null;
    }
    if (!record.user.isActive) return null;

    prisma.apiKey
      .update({
        where: { id: record.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});

    return {
      user: record.user,
      method: "api_key",
      apiKeyId: record.id,
    };
  }

  const sessionUser = await getCurrentUser();
  if (!sessionUser) return null;

  return {
    user: sessionUser,
    method: "session",
  };
}

export function parseVisibilityFlag(params: {
  visibility?: unknown;
  isPublic?: unknown;
  defaultPublic?: boolean;
}): { ok: true; isPublic: boolean } | { ok: false; error: string } {
  if (params.visibility !== undefined && params.visibility !== null && params.visibility !== "") {
    const val = String(params.visibility).trim().toLowerCase();
    if (val === "public") return { ok: true, isPublic: true };
    if (val === "private") return { ok: true, isPublic: false };
    return {
      ok: false,
      error: 'Invalid visibility value. Use "public" or "private".',
    };
  }

  if (params.isPublic !== undefined && params.isPublic !== null && params.isPublic !== "") {
    if (typeof params.isPublic === "boolean") {
      return { ok: true, isPublic: params.isPublic };
    }
    const val = String(params.isPublic).trim().toLowerCase();
    if (val === "true" || val === "1") return { ok: true, isPublic: true };
    if (val === "false" || val === "0") return { ok: true, isPublic: false };
    return {
      ok: false,
      error: 'Invalid isPublic value. Use true/false or "public"/"private".',
    };
  }

  return { ok: true, isPublic: params.defaultPublic ?? false };
}

export function formatApiFile(
  file: FileObject & { owner?: { id: string; name: string; email: string } },
  baseUrl: string
) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    id: file.id,
    slug: file.slug,
    filename: file.filename,
    mimeType: file.mimeType,
    size: Number(file.size),
    isPublic: file.isPublic,
    visibility: file.isPublic ? ("public" as const) : ("private" as const),
    downloads: file.downloads,
    url: `${cleanBase}/${file.slug}`,
    downloadUrl: `${cleanBase}/${file.slug}?download=1`,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
    ...(file.owner ? { owner: file.owner } : {}),
  };
}

