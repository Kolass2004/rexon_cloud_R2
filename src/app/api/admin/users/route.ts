import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import {
  generateOpaqueToken,
  getCurrentUser,
  hashToken,
} from "@/lib/auth";
import { getAppUrl, isGmailConfigured } from "@/lib/config";
import { sendAccountCreatedEmail } from "@/lib/mailer";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const INVITE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export async function POST(request: NextRequest) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role === "ADMIN" ? Role.ADMIN : Role.USER;
  const password = typeof body?.password === "string" ? body.password : "";
  const sendInviteEmail = Boolean(body?.sendInviteEmail);

  if (!name || !email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Valid name and email address are required." },
      { status: 400 }
    );
  }

  if (!sendInviteEmail && password.length < 8) {
    return NextResponse.json(
      {
        error:
          "Provide a password (8+ characters) or enable Gmail invite so the user can set their own password.",
      },
      { status: 400 }
    );
  }

  if (sendInviteEmail && !isGmailConfigured()) {
    return NextResponse.json(
      {
        error:
          "SMTP is not configured. Either configure SMTP_USER/SMTP_PASS or create the account with an explicit password.",
      },
      { status: 503 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const effectivePassword =
    password.length >= 8 ? password : generateOpaqueToken(16);

  const created = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: hashPassword(effectivePassword),
      role,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  let emailSent = false;
  let emailWarning: string | undefined;

  if (sendInviteEmail) {
    try {
      const baseUrl = getAppUrl(request.nextUrl.origin);
      const rawToken = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          tokenHash: hashToken(rawToken),
          userId: created.id,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        },
      });

      await sendAccountCreatedEmail({
        to: created.email,
        name: created.name,
        loginUrl: `${baseUrl}/login`,
        setPasswordUrl:
          password.length >= 8
            ? undefined
            : `${baseUrl}/reset-password?token=${rawToken}`,
        tempPassword: password.length >= 8 ? password : undefined,
      });
      emailSent = true;
    } catch (err) {
      console.error("Failed to send welcome email:", err);
      emailWarning =
        "Account was created, but the Gmail invite email failed to send.";
    }
  }

  return NextResponse.json(
    {
      user: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        fileCount: 0,
        totalBytes: 0,
      },
      emailSent,
      ...(emailWarning ? { warning: emailWarning } : {}),
    },
    { status: 201 }
  );
}

