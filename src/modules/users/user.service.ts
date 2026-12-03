import { z } from "zod";
import { prisma } from "../../config/database.js";
import { Prisma, type Role } from "../../generated/prisma/client.js";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const updateRoleSchema = z.strictObject({
  role: z.enum(["admin", "developer"]),
});

const userIdSchema = z.uuid();

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "developer";
  createdAt: string;
};

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export type UpdateRoleResult =
  | { outcome: "missing" }
  | { outcome: "last-admin" }
  | { outcome: "updated"; user: PublicUser };

export function parseUserId(id: unknown): string {
  return userIdSchema.parse(id);
}

export function parseUpdateRole(body: unknown): UpdateRoleInput {
  return updateRoleSchema.parse(body);
}

export async function listUsers(): Promise<PublicUser[]> {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: userSelect,
  });

  return users.map(toPublicUser);
}

export async function updateUserRole(id: string, role: UpdateRoleInput["role"]): Promise<UpdateRoleResult> {
  const nextRole: Role = role === "admin" ? "ADMIN" : "DEVELOPER";

  return prisma.$transaction(async (tx) => {
    if (nextRole === "DEVELOPER") {
      await tx.$queryRaw`SELECT id FROM users WHERE role = 'ADMIN' FOR UPDATE`;
    }

    const user = await tx.user.findUnique({
      where: { id },
      select: userSelect,
    });

    if (!user) {
      return { outcome: "missing" };
    }

    if (user.role === "ADMIN" && nextRole === "DEVELOPER") {
      const admins = await tx.user.count({ where: { role: "ADMIN" } });

      if (admins <= 1) {
        return { outcome: "last-admin" };
      }
    }

    const updated = await tx.user.update({
      where: { id },
      data: { role: nextRole },
      select: userSelect,
    });

    return { outcome: "updated", user: toPublicUser(updated) };
  });
}

function toPublicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "ADMIN" ? "admin" : "developer",
    createdAt: user.createdAt.toISOString(),
  };
}
