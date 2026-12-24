import { Router } from "express";
import {
  getMe,
  postLogin,
  postLogout,
  postRegister,
  postResendVerification,
  postVerifyEmail,
} from "./auth.controller.js";

export const authRouter = Router();

authRouter.post("/register", postRegister);
authRouter.post("/login", postLogin);
authRouter.post("/verify-email", postVerifyEmail);
authRouter.post("/resend-verification", postResendVerification);
authRouter.post("/logout", postLogout);
authRouter.get("/me", getMe);
