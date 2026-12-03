import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../middleware/error.middleware.js";
import {
  getCurrentUser,
  loginUser,
  parseLogin,
  parseRegister,
  registerUser,
  type LoginInput,
  type RegisterInput,
} from "./auth.service.js";

export function postRegister(req: Request, res: Response, next: NextFunction): void {
  let input: RegisterInput;

  try {
    input = parseRegister(req.body);
  } catch (error) {
    if (error instanceof ZodError) {
      next(new HttpError(400, validationMessage(error)));
      return;
    }

    next(error);
    return;
  }

  registerUser(input)
    .then((session) => {
      res.status(201).json({
        success: true,
        message: "User registered",
        data: session,
      });
    })
    .catch(next);
}

export function postLogin(req: Request, res: Response, next: NextFunction): void {
  let input: LoginInput;

  try {
    input = parseLogin(req.body);
  } catch (error) {
    if (error instanceof ZodError) {
      next(new HttpError(400, validationMessage(error)));
      return;
    }

    next(error);
    return;
  }

  loginUser(input)
    .then((session) => {
      res.status(200).json({
        success: true,
        message: "Logged in",
        data: session,
      });
    })
    .catch(next);
}

export function postLogout(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    message: "Logged out",
  });
}

export function getMe(req: Request, res: Response, next: NextFunction): void {
  getCurrentUser(req.header("authorization"))
    .then((user) => {
      res.status(200).json({
        success: true,
        data: user,
      });
    })
    .catch(next);
}

function validationMessage(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const name = issue.path.map(String).join(".") || "body";
      return `${name}: ${issue.message}`;
    })
    .join("; ");
}
