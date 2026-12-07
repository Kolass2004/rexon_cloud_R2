import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import {
  generateOpaqueToken,
  getCurrentUser,
  hashToken,
  revokeAllUserSessions,
} from "@/lib/auth";
import { getAppUrl, isGmailConfigured } from "@/lib/config";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { deleteR2Object } from "@/lib/r2";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/admin/users/[id]">
) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);

  if (body?.action === "send-reset") {
    if (!isGmailConfigured()) {
      return NextResponse.json(
        { error: "Gmail SMTP is not configured on this server." },
        { status: 503 }
      );
    }

    await prisma.passwordResetToken.updateMany({
      where: { userId: target.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    const rawToken = generateOpaqueToken(32);
    await prisma.passwordResetToken.create({
      data: {
        tokenHash: hashToken(rawToken),
        userId: target.id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 30),
      },
    });

    const baseUrl = getAppUrl(request.nextUrl.origin);
    await sendPasswordResetEmail({
      to: target.email,
      name: target.name,
      resetUrl: `${baseUrl}/reset-password?token=${rawToken}`,
    });

    return NextResponse.json({ ok: true, message: `Reset link sent to ${target.email}.` });
  }

  const updates: {
    name?: string;
    email?: string;
    role?: Role;
    isActive?: boolean;
  } = {};

  if (body?.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) {
      return NextResponse.json(
        { error: "Name must be between 1 and 100 characters." },
        { status: 400 }
      );
    }
    updates.name = name;
  }

  if (body?.email !== undefined) {
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }
    if (email !== target.email) {
      const conflict = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (conflict && conflict.id !== target.id) {
        return NextResponse.json(
          { error: "Another account already uses this email." },
          { status: 409 }
        );
      }
    }
    updates.email = email;
  }

  if (body?.role === "ADMIN" || body?.role === "USER") {
    if (target.id === admin.id && body.role !== Role.ADMIN) {
      return NextResponse.json(
        { error: "You cannot demote your own admin account." },
        { status: 400 }
      );
    }
    updates.role = body.role === "ADMIN" ? Role.ADMIN : Role.USER;
  }

  if (typeof body?.isActive === "boolean") {
    if (target.id === admin.id && !body.isActive) {
      return NextResponse.json(
        { error: "You cannot disable your own account." },
        { status: 400 }
      );
    }
    updates.isActive = body.isActive;
  }

  const updated = await prisma.user.update({
    where: { id },
    data: updates,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  if (updates.isActive === false) {
    await revokeAllUserSessions(id);
  }

  return NextResponse.json({
    user: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  _request: NextRequest,
  context: RouteContext<"/api/admin/users/[id]">
) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === admin.id) {
    return NextResponse.json(
      { error: "You cannot delete your own account." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    include: { files: { select: { r2Key: true } } },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  for (const file of target.files) {
    await deleteR2Object(file.r2Key).catch((err) => {
      console.warn("Failed deleting R2 object during user delete:", err);
    });
  }

  await prisma.user.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}

