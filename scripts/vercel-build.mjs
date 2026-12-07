import { execSync } from "node:child_process";

const candidates = [
  process.env.DATABASE_URL?.trim(),
  process.env.POSTGRES_URL?.trim(),
  process.env.DATABASE_URL_POOLED?.trim(),
];

const pgUrl = candidates.find(
  (u) => u && (u.startsWith("postgres://") || u.startsWith("postgresql://"))
);

if (pgUrl) {
  console.log("[vercel-build] PostgreSQL connection string detected.");
  const buildEnv = { ...process.env, DATABASE_URL: pgUrl };
  execSync("npx prisma generate --schema=prisma/schema.postgres.prisma", {
    stdio: "inherit",
    env: buildEnv,
  });
  execSync("npx prisma db push --schema=prisma/schema.postgres.prisma", {
    stdio: "inherit",
    env: buildEnv,
  });
} else {
  if (process.env.VERCEL === "1") {
    console.warn(
      "[vercel-build] WARNING: No postgres:// DATABASE_URL or POSTGRES_URL found. SQLite files are read-only/ephemeral on Vercel."
    );
  }
  execSync("npx prisma generate --schema=prisma/schema.prisma", {
    stdio: "inherit",
  });
}

execSync("npx next build", { stdio: "inherit" });
