import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../config/database.js";
import { Prisma, type Role } from "../../generated/prisma/client.js";

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const BCRYPT_ROUNDS = 12;

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72),
});

const accessTokenSchema = z.object({
  sub: z.uuid(),
  role: z.enum(["ADMIN", "DEVELOPER"]),
});

type UserRecord = {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
};

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "developer";
  createdAt: string;
};

export type AuthSession = {
  token: string;
  user: PublicUser;
};

export function parseRegister(body: unknown): RegisterInput {
  return registerSchema.parse(body);
}

export function parseLogin(body: unknown): LoginInput {
  return loginSchema.parse(body);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function registerUser(input: RegisterInput): Promise<AuthSession> {
  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: "DEVELOPER",
      },
    });

    return sessionFor(user);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AuthError(409, "Email is already registered");
    }

    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<AuthSession> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new AuthError(401, "Invalid email or password");
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);

  if (!matches) {
    throw new AuthError(401, "Invalid email or password");
  }

  return sessionFor(user);
}

export async function readAccessUser(authorization: string | undefined): Promise<UserRecord> {
  const userId = verifyAccessToken(authorization);
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AuthError(401, "Invalid access token");
  }

  return user;
}

export async function getCurrentUser(authorization: string | undefined): Promise<PublicUser> {
  const user = await readAccessUser(authorization);
  return toPublicUser(user);
}

function sessionFor(user: UserRecord): AuthSession {
  return {
    token: signAccessToken(user.id, user.role),
    user: toPublicUser(user),
  };
}

function signAccessToken(userId: string, role: Role): string {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    expiresIn: TOKEN_TTL_SECONDS,
  });
}

function verifyAccessToken(authorization: string | undefined): string {
  const token = bearerToken(authorization);

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    return accessTokenSchema.parse(decoded).sub;
  } catch {
    throw new AuthError(401, "Invalid access token");
  }
}

function bearerToken(authorization: string | undefined): string {
  if (!authorization) {
    throw new AuthError(401, "Missing access token");
  }

  const [scheme, token, extra] = authorization.split(" ");

  if (scheme !== "Bearer" || !token || extra !== undefined) {
    throw new AuthError(401, "Missing access token");
  }

  return token;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "ADMIN" ? "admin" : "developer",
    createdAt: user.createdAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
