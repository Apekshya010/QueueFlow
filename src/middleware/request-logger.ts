import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.js";

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const started = process.hrtime.bigint();

  res.on("finish", () => {
    const duration = Math.round(Number(process.hrtime.bigint() - started) / 1_000_000);
    const path = requestPath(req);

    logger.info(
      {
        method: req.method,
        path,
        status: res.statusCode,
        duration,
      },
      `${req.method} ${path} ${res.statusCode}`,
    );
  });

  next();
}

function requestPath(req: Request): string {
  const path = req.originalUrl.split("?")[0];

  if (path && path.length > 0) {
    return path;
  }

  return req.path;
}
