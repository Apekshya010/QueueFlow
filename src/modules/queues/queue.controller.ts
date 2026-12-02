import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middleware/error.middleware.js";
import {
  getQueueDescription,
  getQueueStats,
  listQueues,
  pauseQueue,
  resumeQueue,
} from "./queue.service.js";

export function getQueues(_req: Request, res: Response, next: NextFunction): void {
  listQueues()
    .then((data) => {
      res.status(200).json({
        success: true,
        data,
      });
    })
    .catch(next);
}

export function getQueueById(req: Request, res: Response, next: NextFunction): void {
  getQueueDescription(firstParam(req.params.id))
    .then((queue) => {
      if (!queue) {
        next(new HttpError(404, "Queue not found"));
        return;
      }

      res.status(200).json({
        success: true,
        data: queue,
      });
    })
    .catch(next);
}

export function getQueueStatsById(req: Request, res: Response, next: NextFunction): void {
  getQueueStats(firstParam(req.params.id))
    .then((stats) => {
      if (!stats) {
        next(new HttpError(404, "Queue not found"));
        return;
      }

      res.status(200).json({
        success: true,
        data: stats,
      });
    })
    .catch(next);
}

export function postQueuePause(req: Request, res: Response, next: NextFunction): void {
  pauseQueue(firstParam(req.params.id))
    .then((queue) => {
      if (!queue) {
        next(new HttpError(404, "Queue not found"));
        return;
      }

      res.status(200).json({
        success: true,
        message: "Queue paused",
        data: queue,
      });
    })
    .catch(next);
}

export function postQueueResume(req: Request, res: Response, next: NextFunction): void {
  resumeQueue(firstParam(req.params.id))
    .then((queue) => {
      if (!queue) {
        next(new HttpError(404, "Queue not found"));
        return;
      }

      res.status(200).json({
        success: true,
        message: "Queue resumed",
        data: queue,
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
