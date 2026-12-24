import type { Request, Response } from "express";
import { env, missingConfig } from "../config/env.js";
import { checkDbConnection } from "../db/client.js";

export function registerHealthRoutes(app: import("express").Express) {
  app.get("/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "helm-api" });
  });

  app.get("/v1/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "helm-api", version: "0.1.0" });
  });

  app.get("/v1/ready", async (_req: Request, res: Response) => {
    const db = await checkDbConnection();
    const checks = {
      api: "ok" as const,
      database: db.ok ? "ok" : env.DATABASE_URL ? "error" : "not_configured",
      redis: env.REDIS_URL ? "configured" : "not_configured",
    };
    const ok = checks.api === "ok" && checks.database === "ok";
    res.status(ok ? 200 : 503).json({
      ok,
      checks,
      notConfigured: missingConfig(),
      ...(db.error && !db.ok ? { errors: { database: db.error } } : {}),
    });
  });
}
