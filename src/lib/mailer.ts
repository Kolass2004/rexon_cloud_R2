import nodemailer from "nodemailer";
import { getSmtpConfig, isGmailConfigured } from "./config";

function createGmailTransporter() {
  const { host, port, secure, user, pass } = getSmtpConfig();
  if (!user || !pass) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in environment variables."
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

function getFromAddress(): string {
  const from = process.env.EMAIL_FROM?.trim();
  if (from) return from;
  const user = getSmtpConfig().user || "noreply@rexonspace.in";
  return `Rexon Cloud <${user}>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
}) {
  if (!isGmailConfigured()) {
    throw new Error("Gmail SMTP credentials are missing.");
  }

  const transporter = createGmailTransporter();
  const safeName = escapeHtml(params.name);

  await transporter.sendMail({
    from: getFromAddress(),
    to: params.to,
    subject: "Reset your Rexon Cloud password",
    text: `Hi ${params.name},\n\nWe received a request to reset your Rexon Cloud password.\nReset link (valid for 30 minutes):\n${params.resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; color: #111827; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
        <p style="font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280; margin: 0 0 12px;">Rexon Cloud</p>
        <h1 style="font-size: 20px; font-weight: 600; margin: 0 0 12px;">Reset your password</h1>
        <p style="font-size: 14px; line-height: 1.6; color: #374151; margin: 0 0 20px;">
          Hi ${safeName}, we received a request to reset your password for <strong>cloud.rexonspace.in</strong>. This link expires in 30 minutes.
        </p>
        <a href="${params.resetUrl}" style="display: inline-block; background: #111827; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 500; padding: 10px 20px; border-radius: 8px;">
          Reset Password
        </a>
        <p style="font-size: 12px; line-height: 1.5; color: #6b7280; margin: 24px 0 0; word-break: break-all;">
          Or paste this URL in your browser:<br />
          ${escapeHtml(params.resetUrl)}
        </p>
      </div>
    `,
  });
}

export async function sendAccountCreatedEmail(params: {
  to: string;
  name: string;
  loginUrl: string;
  setPasswordUrl?: string;
  tempPassword?: string;
}) {
  if (!isGmailConfigured()) {
    throw new Error("Gmail SMTP credentials are missing.");
  }

  const transporter = createGmailTransporter();
  const safeName = escapeHtml(params.name);

  const actionUrl = params.setPasswordUrl || params.loginUrl;
  const actionLabel = params.setPasswordUrl ? "Set Your Password" : "Sign In";

  await transporter.sendMail({
    from: getFromAddress(),
    to: params.to,
    subject: "Your Rexon Cloud account is ready",
    text: [
      `Hi ${params.name},`,
      "",
      "An administrator created a Rexon Cloud account for you.",
      params.tempPassword ? `Temporary password: ${params.tempPassword}` : "",
      params.setPasswordUrl
        ? `Set your password here (valid for 24 hours): ${params.setPasswordUrl}`
        : `Sign in here: ${params.loginUrl}`,
    ]
      .filter(Boolean)
      .join("\n"),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; color: #111827; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
        <p style="font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280; margin: 0 0 12px;">Rexon Cloud</p>
        <h1 style="font-size: 20px; font-weight: 600; margin: 0 0 12px;">Welcome, ${safeName}</h1>
        <p style="font-size: 14px; line-height: 1.6; color: #374151; margin: 0 0 16px;">
          An administrator has created your account on <strong>cloud.rexonspace.in</strong>.
        </p>
        ${
          params.tempPassword
            ? `<p style="font-size: 13px; background: #f3f4f6; padding: 10px 12px; border-radius: 6px; font-family: monospace; margin: 0 0 20px;">Temporary password: <strong>${escapeHtml(params.tempPassword)}</strong></p>`
            : ""
        }
        <a href="${actionUrl}" style="display: inline-block; background: #111827; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 500; padding: 10px 20px; border-radius: 8px;">
          ${actionLabel}
        </a>
      </div>
    `,
  });
}

export async function sendTestEmail(to: string) {
  const transporter = createGmailTransporter();
  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject: "Rexon Cloud — Gmail SMTP Test",
    text: "Your Gmail SMTP configuration for cloud.rexonspace.in is working correctly.",
    html: `<p style="font-family: sans-serif; font-size: 14px; color: #111827;">Your Gmail SMTP configuration for <strong>cloud.rexonspace.in</strong> is working correctly.</p>`,
  });
}

