import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { getWorkerById, getWorkers } from "./worker.controller.js";

export const workerRouter = Router();

workerRouter.use(requireAuth);
workerRouter.get("/", getWorkers);
workerRouter.get("/:id", getWorkerById);
