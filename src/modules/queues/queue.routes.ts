import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth.middleware.js";
import {
  getQueueById,
  getQueues,
  getQueueStatsById,
  postQueuePause,
  postQueueResume,
} from "./queue.controller.js";

export const queueRouter = Router();

queueRouter.use(requireAuth);

queueRouter.get("/", getQueues);
queueRouter.get("/:id/stats", getQueueStatsById);
queueRouter.post("/:id/pause", requireAdmin, postQueuePause);
queueRouter.post("/:id/resume", requireAdmin, postQueueResume);
queueRouter.get("/:id", getQueueById);
