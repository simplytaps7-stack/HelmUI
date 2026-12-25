import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { optionalAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { requestId } from "./middleware/request-id.js";
import { csrfProtection } from "./middleware/csrf.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { actionsRouter } from "./routes/actions.js";
import { jobsRouter } from "./routes/jobs.js";
import { searchRouter } from "./routes/search.js";
import { playbooksRouter } from "./routes/playbooks.js";
import { playbookRunsRouter, workflowRunsRouter } from "./routes/workflow-runs.js";
import { workflowRecordingsRouter } from "./routes/workflow-recordings.js";
import { executionRouter } from "./routes/execution.js";
import { skillsRouter } from "./routes/skills.js";
import { procedureSkillsRouter } from "./routes/procedure-skills.js";
import { activityRouter } from "./routes/activity.js";
import { agentRouter } from "./routes/agent.js";
import { agentToolsRouter } from "./routes/agent-tools.js";
import { authRouter } from "./routes/auth.js";
import { browserRouter } from "./routes/browser-sessions.js";
import { chatRouter } from "./routes/chat.js";
import { workspaceSettingsRouter } from "./routes/workspace-settings.js";
import { chatMessagesRouter } from "./routes/chat-messages.js";
import { chatV1Router } from "./routes/chat-v1.js";
import { computerRouter } from "./routes/computer.js";
import { computerSessionsRouter } from "./routes/computer-sessions.js";
import { connectionsRouter } from "./routes/connections.js";
import { calendarRouter } from "./routes/calendar.js";
import { mailRouter } from "./routes/mail.js";
import { filesRouter } from "./routes/files.js";
import { registerHealthRoutes } from "./routes/health.js";
import { hydrationRouter } from "./routes/hydration.js";
import { ideasRouter } from "./routes/ideas.js";
import { reAnalyticsRouter, reLeadSettingsRouter, reLeadsRouter } from "./routes/re-leads.js";
import { reOpsRouter } from "./routes/re-ops.js";
import { feedbackRouter } from "./routes/feedback.js";
import { reWebhooksRouter } from "./routes/re-webhooks.js";
import { rePropertiesRouter } from "./routes/re-properties.js";
import { reDealsRouter } from "./routes/re-deals.js";
import { taxFirmRouter, taxNoticesRouter, taxRequestsRouter, taxActivityRouter } from "./routes/tax-notices.js";
import { tcOpsRouter } from "./routes/tc-ops.js";
import { taxDeskRouter } from "./routes/tax-desk.js";
import { taxJourneyRouter } from "./routes/tax-journey.js";
import { reTeamRouter } from "./routes/re-team.js";
import { goalsRouter } from "./routes/goals.js";
import { meRouter } from "./routes/me.js";
import { notificationsRouter } from "./routes/notifications.js";
import { tasksRouter } from "./routes/tasks.js";
import { threadMessagesRouter } from "./routes/thread-messages.js";
import { threadsRouter } from "./routes/threads.js";
import { workspaceRouter } from "./routes/workspace.js";
import { internalOcrRouter } from "./routes/internal-ocr.js";


export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN", "Referrer-Policy": "strict-origin-when-cross-origin" });
    if (env.NODE_ENV === "production") res.set("Strict-Transport-Security", "max-age=31536000"); // browsers ignore it on plain http
    next();
  });

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, _res) => req.requestId,
      customProps: (req) => ({ requestId: req.requestId }),
    }),
  );
  const corsOrigin = env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",").map((s) => s.trim());
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(["/v1/files/upload", "/v1/tax/requests"], express.json({ limit: "15mb" })); // base64 of a 10MB file; other routes keep 2mb
  app.use(express.json({ limit: "2mb", verify: (req: any, _res, buf) => { req.rawBody = buf; } })); // rawBody: webhook signature checks
  app.use(cookieParser());
  app.use(optionalAuth);
  app.use(csrfProtection);
  app.use("/v1/auth", rateLimit("auth", { windowMs: 60_000, max: 60 }));
  app.use("/v1/chat", rateLimit("chat", { windowMs: 60_000, max: 120 }));
  app.use("/v1/connections", rateLimit("connections", { windowMs: 60_000, max: 120 }));
  app.use("/v1/actions", rateLimit("actions", { windowMs: 60_000, max: 120 }));
  app.use("/v1/agent/tools", rateLimit("agent-tools", { windowMs: 60_000, max: 120 }));
  app.use("/v1/skills", rateLimit("skills", { windowMs: 60_000, max: 120 }));

  registerHealthRoutes(app);
  app.use("/v1/auth", authRouter);
  app.use("/api/chat", chatRouter);
  app.use("/v1/me", meRouter);
  app.use("/v1/agent/tools", agentToolsRouter);
  app.use("/v1/jobs", jobsRouter);
  app.use("/v1/search", searchRouter);
  app.use("/v1/skills", skillsRouter);
  app.use("/v1/procedure-skills", procedureSkillsRouter);
  app.use("/v1/agent", agentRouter);
  app.use("/v1/execution", executionRouter);
  app.use("/v1/activity", activityRouter);
  app.use("/v1/actions", actionsRouter);
  app.use("/v1/tasks", tasksRouter);
  app.use("/v1/ideas", ideasRouter);
  app.use("/v1/re/leads", reLeadsRouter);
  app.use("/v1/re/ops", reOpsRouter);
  app.use("/v1/feedback", rateLimit("feedback", { windowMs: 60_000, max: 30 }), feedbackRouter);
  app.use("/v1/re/settings", reLeadSettingsRouter);
  app.use("/v1/re/webhooks", reWebhooksRouter);
  app.use("/v1/re/analytics", reAnalyticsRouter);
  app.use("/v1/workspace", workspaceSettingsRouter);
  app.use("/v1/re/properties", rePropertiesRouter);
  app.use("/v1/re/deals", reDealsRouter);
  app.use("/v1/tax/firm", taxFirmRouter);
  app.use("/v1/tax/journey", taxJourneyRouter);
  app.use("/v1/tax/desk", taxDeskRouter);
  app.use("/v1/tax/notices", taxNoticesRouter);
  app.use("/v1/tax/activity", taxActivityRouter);
  app.use("/v1/tax/requests", taxRequestsRouter);
  app.use("/v1/tc", tcOpsRouter);
  app.use("/v1/re/team", reTeamRouter);
  app.use("/v1/goals", goalsRouter);
  app.use("/v1/playbooks/:id/runs", playbookRunsRouter);
  app.use("/v1/workflow-runs", workflowRunsRouter);
  app.use("/v1/workflow-recordings", workflowRecordingsRouter);
  app.use("/v1/playbooks", playbooksRouter);
  app.use("/v1/threads/:id/messages", threadMessagesRouter);
  app.use("/v1/threads", threadsRouter);
  app.use("/v1/notifications", notificationsRouter);
  app.use("/v1/connections", connectionsRouter);
  app.use("/v1/mail", mailRouter);
  app.use("/v1/calendar", calendarRouter);
  app.use("/v1/workspace", workspaceRouter);
  app.use("/v1/chat", chatV1Router);
  app.use("/v1/chat/messages", chatMessagesRouter);
  app.use("/v1/browser", browserRouter);
  app.use("/v1/computer", computerSessionsRouter);
  app.use("/v1/computer", computerRouter);
  app.use("/v1/files", filesRouter);
  app.use("/internal/ocr", internalOcrRouter);
  app.use("/v1", hydrationRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}




