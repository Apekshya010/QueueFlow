import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth.middleware.js";
import { getUsers, patchUserRole } from "./user.controller.js";

export const userRouter = Router();

userRouter.use(requireAuth, requireAdmin);

userRouter.get("/", getUsers);
userRouter.patch("/:id", patchUserRole);
