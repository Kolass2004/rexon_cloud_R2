import { execSync } from "node:child_process";

const candidates = [
  process.env.DATABASE_URL?.trim(),
  process.env.POSTGRES_URL?.trim(),
  process.env.DATABASE_URL_POOLED?.trim(),
];

const pgUrl = candidates.find(
  (u) => u && (u.startsWith("postgres://") || u.startsWith("postgresql://"))
);

const schema = pgUrl
  ? "prisma/schema.postgres.prisma"
  : "prisma/schema.prisma";

console.log(`[prisma-generate] Using ${schema}`);
execSync(`npx prisma generate --schema=${schema}`, {
  stdio: "inherit",
  env: pgUrl ? { ...process.env, DATABASE_URL: pgUrl } : process.env,
});
