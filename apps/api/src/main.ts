import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env, missingConfig } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { closeDb } from "./db/client.js";
import { ensureDevSeed } from "./db/bootstrap.js";
import { runWorkerOnce } from "./lib/worker.js";
import { DATA_PURGE_INTERVAL_MS, DATA_PURGE_ON_STARTUP, DATA_RETENTION_DAYS, purgeExpiredGeneratedData } from "./lib/data-retention.js";

export async function main() {
  process.on("unhandledRejection", (err) => logger.error({ err }, "unhandled promise rejection (kept running)"));
  for (const m of missingConfig()) logger.warn(`[helm-api] not configured: ${m.key} -> ${m.effect}`);
  if (env.DATABASE_URL) {
    await ensureDevSeed();
    logger.info("database seed ensured");
    if (DATA_PURGE_ON_STARTUP) {
      void purgeExpiredGeneratedData().catch((err) => logger.error({ err }, "startup data retention purge failed"));
    }
  } else {
    logger.warn("DATABASE_URL not configured; Step 1 DB-backed endpoints will fail");
  }

  const app = createApp();
  const server = createServer(app);

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.error({ port: env.PORT }, `[helm-api] port ${env.PORT} already in use. Stop the other process (python port_killer.py 8787) or close the existing pnpm dev.`);
      process.exit(1);
    }
    logger.error({ err }, "server listen error");
    process.exit(1);
  });

  const workerId = `api-worker_${process.pid}`;
  const inlineWorker = process.env.INLINE_WORKER ? process.env.INLINE_WORKER !== "false" : env.NODE_ENV !== "production";
  let workerTimer: NodeJS.Timeout | null = null;
  let retentionTimer: NodeJS.Timeout | null = null;
  const tickWorker = async () => {
    try {
      const r = await runWorkerOnce(workerId);
      if (r) setImmediate(() => { void tickWorker(); });
    } catch (err) {
      logger.error({ err }, "inline worker tick failed");
    }
  };
  if (inlineWorker) {
    workerTimer = setInterval(() => { void tickWorker(); }, 1500);
    void tickWorker();
    logger.info({ workerId }, "inline worker enabled");
  }
  if (env.DATABASE_URL) {
    retentionTimer = setInterval(() => {
      void purgeExpiredGeneratedData().catch((err) => logger.error({ err }, "scheduled data retention purge failed"));
    }, DATA_PURGE_INTERVAL_MS);
    // Tax notice deadline reminders: hourly; each notice alerts at most once a day.
    const scanTax = () => void import("./routes/tax-notices.js").then((m) => m.taxDeadlineScan()).then(() => import("./routes/tax-desk.js")).then((m) => m.sendDigests()).catch((err) => logger.error({ err }, "tax deadline scan failed"));
    setInterval(scanTax, 60 * 60 * 1000).unref(); setTimeout(scanTax, 30_000).unref();
    logger.info({ retentionDays: DATA_RETENTION_DAYS, intervalMs: DATA_PURGE_INTERVAL_MS, startupPurge: DATA_PURGE_ON_STARTUP }, "data retention enabled");
  }

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, `[helm-api] listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    logger.info("shutting down");
    if (workerTimer) clearInterval(workerTimer);
    if (retentionTimer) clearInterval(retentionTimer);
    server.close();
    await closeDb().catch((err) => logger.error({ err }, "error closing db"));
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

