import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodSchema } from "zod";
import { logger } from "../lib/logger.js";

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    details?: unknown;
  };
};

export class AppError extends Error {
  code: string;
  status: number;
  retryable: boolean;
  details?: unknown;

  constructor(args: { code: string; message: string; status?: number; retryable?: boolean; details?: unknown }) {
    super(args.message);
    this.code = args.code;
    this.status = args.status ?? 500;
    this.retryable = args.retryable ?? this.status >= 500;
    this.details = args.details;
  }
}

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new AppError({ code: "not_found", message: "Route not found", status: 404, retryable: false }));
}

export function errorHandler(err: unknown, req: Request, res: Response<ApiErrorBody>, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "validation_error",
        message: "Invalid request",
        retryable: false,
        details: err.flatten(),
      },
    });
  }

  const appErr =
    err instanceof AppError
      ? err
      : // policy helpers (e.g. approval-policy) throw plain errors tagged with a 4xx status + code
        err instanceof Error && typeof (err as any).status === "number" && (err as any).status >= 400 && (err as any).status < 500 && typeof (err as any).code === "string"
      ? new AppError({ code: (err as any).code, message: err.message, status: (err as any).status, retryable: false, details: (err as any).details })
      : new AppError({
          code: "internal_error",
          message: err instanceof Error ? err.message : "Internal server error",
          status: 500,
          retryable: true,
        });

  if (appErr.status >= 500) {
    logger.error({ err, requestId: req.requestId, path: req.path, method: req.method }, "request failed");
  }

  return res.status(appErr.status).json({
    error: {
      code: appErr.code,
      message: appErr.message,
      retryable: appErr.retryable,
      ...(appErr.details !== undefined ? { details: appErr.details } : {}),
    },
  });
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return next(parsed.error);
    req.body = parsed.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return next(parsed.error);
    req.query = parsed.data as any;
    next();
  };
}
