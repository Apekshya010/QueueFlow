import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { getOverview } from "./analytics.controller.js";

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);
analyticsRouter.get("/overview", getOverview);
