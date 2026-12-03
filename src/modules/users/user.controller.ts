import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../middleware/error.middleware.js";
import {
  listUsers,
  parseUpdateRole,
  parseUserId,
  updateUserRole,
  type UpdateRoleInput,
} from "./user.service.js";

export function getUsers(_req: Request, res: Response, next: NextFunction): void {
  listUsers()
    .then((users) => {
      res.status(200).json({
        success: true,
        data: users,
      });
    })
    .catch(next);
}

export function patchUserRole(req: Request, res: Response, next: NextFunction): void {
  let id: string;

  try {
    id = parseUserId(firstParam(req.params.id));
  } catch (error) {
    if (error instanceof ZodError) {
      next(new HttpError(404, "User not found"));
      return;
    }

    next(error);
    return;
  }

  let input: UpdateRoleInput;

  try {
    input = parseUpdateRole(req.body);
  } catch (error) {
    if (error instanceof ZodError) {
      next(new HttpError(400, validationMessage(error)));
      return;
    }

    next(error);
    return;
  }

  updateUserRole(id, input.role)
    .then((result) => {
      if (result.outcome === "missing") {
        next(new HttpError(404, "User not found"));
        return;
      }

      if (result.outcome === "last-admin") {
        next(new HttpError(409, "The last admin cannot be demoted"));
        return;
      }

      res.status(200).json({
        success: true,
        message: "User role updated",
        data: result.user,
      });
    })
    .catch(next);
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function validationMessage(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const name = issue.path.map(String).join(".") || "body";
      return `${name}: ${issue.message}`;
    })
    .join("; ");
}
