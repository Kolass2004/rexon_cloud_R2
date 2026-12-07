import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function resolveRuntimeDatabaseUrl(): string | undefined {
  const pooled = process.env.DATABASE_URL_POOLED?.trim();
  if (
    pooled &&
    (pooled.startsWith("postgres://") || pooled.startsWith("postgresql://"))
  ) {
    return pooled;
  }

  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl && !dbUrl.startsWith("prisma+postgres://")) {
    return dbUrl;
  }

  const pgFallback = process.env.POSTGRES_URL?.trim();
  if (
    pgFallback &&
    (pgFallback.startsWith("postgres://") || pgFallback.startsWith("postgresql://"))
  ) {
    return pgFallback;
  }
  return dbUrl;
}

function createPrismaClient() {
  const runtimeUrl = resolveRuntimeDatabaseUrl();
  return new PrismaClient({
    ...(runtimeUrl ? { datasources: { db: { url: runtimeUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

const cached = globalForPrisma.prisma;
const isStaleClient = Boolean(cached && !("apiKey" in cached));

if (isStaleClient && cached) {
  void cached.$disconnect().catch(() => {});
}

export const prisma =
  cached && !isStaleClient ? cached : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
