import { Role } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isGmailConfigured } from "@/lib/config";
import { sendTestEmail } from "@/lib/mailer";

export async function POST(request: NextRequest) {
  const admin = await getCurrentUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isGmailConfigured()) {
    return NextResponse.json(
      { error: "SMTP_USER and SMTP_PASS are not configured." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const to =
    typeof body?.to === "string" && body.to.trim().includes("@")
      ? body.to.trim()
      : admin.email;

  try {
    await sendTestEmail(to);
    return NextResponse.json({ ok: true, message: `Test email sent to ${to}.` });
  } catch (err) {
    console.error("Test email failed:", err);
    return NextResponse.json(
      { error: "Failed to send test email. Verify Gmail App Password." },
      { status: 500 }
    );
  }
}

