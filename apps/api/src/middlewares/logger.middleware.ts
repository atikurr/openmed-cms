import { pinoHttp } from "pino-http";

import { LOG_ROUTES } from "../constants/logger.constants.js";

import { logger } from "../config/logger.js";

import type { Request, RequestHandler, Response } from "express";

function summary(
  req: Request,
  res: Response,
  timing: { responseTime: number },
) {
  const path = req.originalUrl.split("?", 1)[0];
  return {
    requestId: res.locals.requestId,
    method: req.method,
    route: path && LOG_ROUTES.has(path) ? path : "unclassified",
    statusCode: res.headersSent && !req.aborted ? res.statusCode : undefined,
    durationMs: Math.max(0, timing.responseTime),
  };
}

export const loggerMiddleware: RequestHandler = pinoHttp<Request, Response>({
  logger,
  genReqId: (_req, res) => res.locals.requestId,
  wrapSerializers: false,
  serializers: { req: () => undefined, res: () => undefined },
  quietResLogger: true,
  customLogLevel: (req, res, error) => {
    if (req.aborted) return "warn";
    if (error || res.statusCode >= 500) return "error";
    if (!res.writableFinished || res.statusCode >= 400) return "warn";
    return "info";
  },
  customSuccessObject: summary,
  customErrorObject: (req, res, _error, timing) => summary(req, res, timing),
  customSuccessMessage: (req, res) =>
    !req.aborted && res.writableFinished ? "HTTP completed" : "HTTP aborted",
  customErrorMessage: (req, res) =>
    !req.aborted && res.writableFinished ? "HTTP failed" : "HTTP aborted",
});
