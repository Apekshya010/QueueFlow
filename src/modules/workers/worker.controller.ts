import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../middleware/error.middleware.js";
import { getWorker, listWorkers, parseWorkerId } from "./worker.service.js";

export function getWorkers(_req: Request, res: Response, next: NextFunction): void {
  listWorkers()
    .then((data) => {
      res.status(200).json({
        success: true,
        data,
      });
    })
    .catch(next);
}

export function getWorkerById(req: Request, res: Response, next: NextFunction): void {
  let id: string;

  try {
    id = parseWorkerId(firstParam(req.params.id));
  } catch (error) {
    if (error instanceof ZodError) {
      next(new HttpError(404, "Worker not found"));
      return;
    }

    next(error);
    return;
  }

  getWorker(id)
    .then((worker) => {
      if (!worker) {
        next(new HttpError(404, "Worker not found"));
        return;
      }

      res.status(200).json({
        success: true,
        data: worker,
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
