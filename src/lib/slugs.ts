import { generateSlug, validateCustomSlug } from "./config";
import { prisma } from "./prisma";

export async function allocateUniqueSlug(customSlug?: string): Promise<
  { ok: true; slug: string } | { ok: false; error: string; status: number }
> {
  if (customSlug && customSlug.trim().length > 0) {
    const validated = validateCustomSlug(customSlug);
    if (!validated.ok) {
      return { ok: false, error: validated.error, status: 400 };
    }
    const existing = await prisma.fileObject.findUnique({
      where: { slug: validated.slug },
      select: { id: true },
    });
    if (existing) {
      return { ok: false, error: "That custom link slug is already in use.", status: 409 };
    }
    return { ok: true, slug: validated.slug };
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateSlug(10);
    const existing = await prisma.fileObject.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return { ok: true, slug: candidate };
    }
  }

  return { ok: false, error: "Could not allocate a unique link slug.", status: 500 };
}

