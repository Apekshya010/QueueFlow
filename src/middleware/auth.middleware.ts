import type { NextFunction, Request, Response } from "express";
import type { Role } from "../generated/prisma/client.js";
import { HttpError } from "./error.middleware.js";
import { readAccessUser } from "../modules/auth/auth.service.js";

export type AuthUser = {
  id: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  readAccessUser(req.header("authorization"))
    .then((user) => {
      req.user = { id: user.id, role: user.role };
      next();
    })
    .catch(next);
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (req.user?.role !== "ADMIN") {
    next(new HttpError(403, "Admin access required"));
    return;
  }

  next();
}
