import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL?.trim() || "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

if (isPostgres) {
  console.log("[vercel-build] PostgreSQL DATABASE_URL detected.");
  execSync("npx prisma generate --schema=prisma/schema.postgres.prisma", {
    stdio: "inherit",
  });
  execSync("npx prisma db push --schema=prisma/schema.postgres.prisma", {
    stdio: "inherit",
  });
} else {
  if (process.env.VERCEL === "1") {
    console.warn(
      "[vercel-build] WARNING: DATABASE_URL is not PostgreSQL. SQLite files are read-only/ephemeral on Vercel; configure a PostgreSQL DATABASE_URL (e.g. Neon / Vercel Postgres / Supabase)."
    );
  }
  execSync("npx prisma generate --schema=prisma/schema.prisma", {
    stdio: "inherit",
  });
}

execSync("npx next build", { stdio: "inherit" });

