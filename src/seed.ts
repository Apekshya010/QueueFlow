import { z } from "zod";
import { disconnectDatabase, prisma } from "./config/database.js";
import { hashPassword } from "./modules/auth/auth.service.js";

const seedEnvSchema = z.object({
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_PASSWORD: z.string().min(8).max(72),
});

async function main(): Promise<void> {
  const parsed = seedEnvSchema.safeParse({
    SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const name = issue.path.map(String).join(".") || "environment";
        return `${name}: ${issue.message}`;
      })
      .join("\n");

    console.error(`Invalid seed environment:\n${details}`);
    process.exit(1);
  }

  const email = parsed.data.SEED_ADMIN_EMAIL.toLowerCase();
  const passwordHash = await hashPassword(parsed.data.SEED_ADMIN_PASSWORD);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name: "QueueFlow Admin",
      passwordHash,
      role: "ADMIN",
      emailVerifiedAt: new Date(),
    },
    create: {
      name: "QueueFlow Admin",
      email,
      passwordHash,
      role: "ADMIN",
      emailVerifiedAt: new Date(),
    },
  });

  console.log(`Seeded admin ${user.email}`);
}

main()
  .then(() => disconnectDatabase())
  .then(() => {
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error(error);
    disconnectDatabase()
      .catch(() => undefined)
      .finally(() => {
        process.exit(1);
      });
  });
