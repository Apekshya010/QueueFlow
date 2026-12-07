import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middleware/error.middleware.js";
import { jobOverview, type JobActor } from "../jobs/job.service.js";

export function getOverview(req: Request, res: Response, next: NextFunction): void {
  const actor = actorFrom(req, next);

  if (!actor) {
    return;
  }

  jobOverview(actor)
    .then((data) => {
      res.status(200).json({
        success: true,
        data,
      });
    })
    .catch(next);
}

function actorFrom(req: Request, next: NextFunction): JobActor | undefined {
  if (!req.user) {
    next(new HttpError(401, "Missing access token"));
    return undefined;
  }

  return req.user;
}
