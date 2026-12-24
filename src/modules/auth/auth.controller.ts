import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../middleware/error.middleware.js";
import {
  getCurrentUser,
  loginUser,
  parseLogin,
  parseRegister,
  parseResend,
  parseVerify,
  registerUser,
  resendVerification,
  verifyEmail,
  type LoginInput,
  type RegisterInput,
  type ResendInput,
  type VerifyInput,
} from "./auth.service.js";

export function postRegister(req: Request, res: Response, next: NextFunction): void {
  let input: RegisterInput;

  try {
    input = parseRegister(req.body);
  } catch (error) {
    next(toHttpError(error));
    return;
  }

  registerUser(input)
    .then((result) => {
      res.status(201).json({
        success: true,
        message: "Check your email to verify your account",
        data: result,
      });
    })
    .catch(next);
}

export function postLogin(req: Request, res: Response, next: NextFunction): void {
  let input: LoginInput;

  try {
    input = parseLogin(req.body);
  } catch (error) {
    next(toHttpError(error));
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

export function postVerifyEmail(req: Request, res: Response, next: NextFunction): void {
  let input: VerifyInput;

  try {
    input = parseVerify(req.body);
  } catch (error) {
    next(toHttpError(error));
    return;
  }

  verifyEmail(input)
    .then(() => {
      res.status(200).json({
        success: true,
        message: "Email verified. You can log in now.",
      });
    })
    .catch(next);
}

export function postResendVerification(req: Request, res: Response, next: NextFunction): void {
  let input: ResendInput;

  try {
    input = parseResend(req.body);
  } catch (error) {
    next(toHttpError(error));
    return;
  }

  resendVerification(input)
    .then((message) => {
      res.status(200).json({
        success: true,
        message,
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

function toHttpError(error: unknown): unknown {
  if (error instanceof ZodError) {
    return new HttpError(400, validationMessage(error));
  }

  return error;
}

function validationMessage(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const name = issue.path.map(String).join(".") || "body";
      return `${name}: ${issue.message}`;
    })
    .join("; ");
}
