import { Router } from "express";
import {
  getQueueById,
  getQueues,
  getQueueStatsById,
  postQueuePause,
  postQueueResume,
} from "./queue.controller.js";

export const queueRouter = Router();

queueRouter.get("/", getQueues);
queueRouter.get("/:id/stats", getQueueStatsById);
queueRouter.post("/:id/pause", postQueuePause);
queueRouter.post("/:id/resume", postQueueResume);
queueRouter.get("/:id", getQueueById);
