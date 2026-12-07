import { NextRequest, NextResponse } from "next/server";
import {
  createSession,
  getCurrentUser,
  revokeAllUserSessions,
  setSessionCookie,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const currentPassword =
    typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword =
    typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || newPassword.length < 4) {
    return NextResponse.json(
      { error: "Current password and a new password (4+ chars) are required." },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 }
    );
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(newPassword) },
  });

  await revokeAllUserSessions(user.id);
  const { rawToken, expiresAt } = await createSession(user.id);
  await setSessionCookie(rawToken, expiresAt);

  return NextResponse.json({ ok: true });
}

