import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL?.trim() || "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

const schema = isPostgres
  ? "prisma/schema.postgres.prisma"
  : "prisma/schema.prisma";

console.log(`[prisma-generate] Using ${schema}`);
execSync(`npx prisma generate --schema=${schema}`, { stdio: "inherit" });

