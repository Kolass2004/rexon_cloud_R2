import { NextRequest, NextResponse } from "next/server";
import { generateOpaqueToken, hashToken } from "@/lib/auth";
import { getAppUrl, isGmailConfigured } from "@/lib/config";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

const RESET_TTL_MS = 1000 * 60 * 30; // 30 minutes

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (user && user.isActive) {
      if (!isGmailConfigured()) {
        console.error(
          "Forgot password requested, but SMTP_USER / SMTP_PASS are not configured."
        );
        return NextResponse.json(
          { error: "Email delivery is not configured on this server." },
          { status: 503 }
        );
      }

      // Invalidate any prior unused tokens for this user
      await prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TTL_MS);

      await prisma.passwordResetToken.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt,
        },
      });

      const baseUrl = getAppUrl(request.nextUrl.origin);
      const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
      });
    }

    return NextResponse.json({
      message:
        "If an active account exists for that email, a reset link has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Unable to send reset email. Check Gmail SMTP settings." },
      { status: 500 }
    );
  }
}

