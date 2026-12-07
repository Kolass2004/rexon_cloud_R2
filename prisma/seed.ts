import { PrismaClient, Role } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || "admin@rexonspace.in").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "AdminPassword123!";
  const name = (process.env.ADMIN_NAME || "Rexon Admin").trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin user already exists: ${email}`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: hashPassword(password),
      role: Role.ADMIN,
      isActive: true,
    },
  });

  console.log(`Seeded initial admin user: ${email}`);
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

