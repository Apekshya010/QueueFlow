import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../config/database.js";
import { Prisma, type Role } from "../../generated/prisma/client.js";
import { MailError, sendMail } from "../../mail/mailer.js";

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const BCRYPT_ROUNDS = 12;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const VERIFY_MESSAGE = "Verify your email before logging in";
const RESEND_MESSAGE = "If that account needs verification, a new email was sent.";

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

const verifySchema = z.object({
  token: z.string().trim().min(1, "Token is required").max(128),
});

const resendSchema = z.object({
  email: emailSchema,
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
  emailVerifiedAt: Date | null;
  createdAt: Date;
};

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyInput = z.infer<typeof verifySchema>;
export type ResendInput = z.infer<typeof resendSchema>;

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

export type RegisterResult = {
  email: string;
};

export function parseRegister(body: unknown): RegisterInput {
  return registerSchema.parse(body);
}

export function parseLogin(body: unknown): LoginInput {
  return loginSchema.parse(body);
}

export function parseVerify(body: unknown): VerifyInput {
  return verifySchema.parse(body);
}

export function parseResend(body: unknown): ResendInput {
  return resendSchema.parse(body);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function registerUser(input: RegisterInput): Promise<RegisterResult> {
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

    await issueVerificationEmail(user);
    return { email: user.email };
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

  if (!user.emailVerifiedAt) {
    throw new AuthError(403, VERIFY_MESSAGE);
  }

  return sessionFor(user);
}

export async function verifyEmail(input: VerifyInput): Promise<void> {
  const tokenHash = hashToken(input.token);
  const record = await prisma.authToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.purpose !== "VERIFY" || record.expiresAt.getTime() <= Date.now()) {
    throw new AuthError(400, "Invalid or expired verification link");
  }

  if (record.usedAt && record.user.emailVerifiedAt) {
    return;
  }

  if (record.usedAt) {
    throw new AuthError(400, "Invalid or expired verification link");
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
    }),
    prisma.authToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);
}

export async function resendVerification(input: ResendInput): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (user && !user.emailVerifiedAt) {
    await issueVerificationEmail(user);
  }

  return RESEND_MESSAGE;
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

async function issueVerificationEmail(user: { id: string; email: string; name: string }): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + VERIFY_TTL_MS);

  await prisma.authToken.updateMany({
    where: {
      userId: user.id,
      purpose: "VERIFY",
      usedAt: null,
    },
    data: { usedAt: new Date() },
  });

  await prisma.authToken.create({
    data: {
      userId: user.id,
      purpose: "VERIFY",
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  });

  const link = `${env.APP_URL.replace(/\/$/, "")}/verify-email?token=${rawToken}`;

  try {
    await sendMail({
      to: user.email,
      subject: "Verify your QueueFlow email",
      text: `Hi ${user.name},\n\nVerify your email by opening this link:\n${link}\n\nThis link expires in 24 hours.`,
      html: `<p>Hi ${escapeHtml(user.name)},</p><p>Verify your email by opening this link:</p><p><a href="${link}">${link}</a></p><p>This link expires in 24 hours.</p>`,
    });
  } catch (error) {
    if (error instanceof MailError) {
      throw new AuthError(503, "Could not send verification email");
    }

    throw error;
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
