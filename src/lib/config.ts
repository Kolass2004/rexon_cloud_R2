import { randomInt } from "node:crypto";

const SLUG_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export const RESERVED_SLUGS = new Set([
  "login",
  "logout",
  "register",
  "signup",
  "forgot-password",
  "reset-password",
  "dashboard",
  "admin",
  "api",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "health",
]);

export function getAppUrl(fallbackOrigin?: string): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (fallbackOrigin) {
    return fallbackOrigin.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim()
  );
}

export function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const parsedPort = Number(process.env.SMTP_PORT?.trim() || "587");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER)?.trim() || "";
  const pass =
    (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD)?.trim() || "";

  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
  };
}

export function isGmailConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export function getServeMode(): "proxy" | "redirect" {
  return process.env.R2_SERVE_MODE?.trim().toLowerCase() === "redirect"
    ? "redirect"
    : "proxy";
}

export function generateSlug(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[randomInt(0, SLUG_ALPHABET.length)];
  }
  return out;
}

export function validateCustomSlug(raw: string): { ok: true; slug: string } | { ok: false; error: string } {
  const slug = raw.trim();
  if (slug.length < 3 || slug.length > 64) {
    return { ok: false, error: "Custom slug must be between 3 and 64 characters." };
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return {
      ok: false,
      error: "Custom slug may only contain letters, numbers, hyphens, and underscores.",
    };
  }
  if (RESERVED_SLUGS.has(slug.toLowerCase())) {
    return { ok: false, error: "That slug is reserved by the application." };
  }
  return { ok: true, slug };
}

export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || "file";
  return base.replace(/[^\w.\-() ]+/g, "_").slice(0, 180) || "file";
}

