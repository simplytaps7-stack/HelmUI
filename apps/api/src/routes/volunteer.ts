import { hasComputerAccess } from "../lib/computer-access.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler } from "express";
import { env } from "../config/env.js";
import { readStoredFile } from "../lib/file-storage.js";
import { ensureVolPlaybooks } from "../lib/volunteer-agent.js";
import * as vol from "../lib/volunteer.js";
import { requireAuth } from "../middleware/auth.js";

// Volunteer Agent API. Rules live in lib/volunteer.ts; this file only maps HTTP to them.
export const volunteerRouter = Router();
const run = (fn: (userId: string, req: Request) => Promise<unknown>, status = 200): RequestHandler => async (req, res, next) => {
  try { res.status(status).json(await fn(req.user?.id ?? "", req)); } catch (e) { next(e); }
};
const id = (req: Request) => String(req.params.id);

// ---------- open to everyone ----------
volunteerRouter.get("/public/projects", run(() => vol.publicProjects()));

// ---------- platform reviewer (key-protected, no account needed; same pattern as the feedback page) ----------
const digest = (v: string) => createHash("sha256").update(v).digest();
const requireAdminKey: RequestHandler = (req, _res, next) => {
  const key = env.VOL_ADMIN_KEY ?? "", given = String(req.headers["x-vol-admin-key"] ?? "");
  if (key.length < 12) return next(vol.fail("vol_admin_off", "Organisation review is off. Set VOL_ADMIN_KEY (12+ characters) in apps/api/.env and restart the API.", 503));
  if (!given || !timingSafeEqual(digest(given), digest(key))) return next(vol.fail("vol_admin_key_invalid", "Wrong reviewer key.", 401));
  next();
};
volunteerRouter.get("/admin/organizations", requireAdminKey, run(() => vol.pendingOrgs()));
volunteerRouter.post("/admin/organizations/:id", requireAdminKey, run((_u, req) => vol.reviewOrg(id(req), req.body)));

volunteerRouter.use(requireAuth);

// ---------- organisation staff ----------
volunteerRouter.get("/workspace", run((u, req) => vol.workspace(u, req.query.orgId ? String(req.query.orgId) : undefined)));
volunteerRouter.post("/organizations", run((u, req) => vol.createOrg(u, req.body), 201));
volunteerRouter.patch("/organizations/:id", run((u, req) => vol.updateOrg(u, id(req), req.body)));
volunteerRouter.post("/organizations/:id/verification", run((u, req) => vol.submitOrgVerification(u, id(req))));
volunteerRouter.post("/invites", run((u, req) => vol.createInvite(u, req.body), 201));
volunteerRouter.post("/invites/preview", run((_u, req) => vol.previewInvite(req.body?.token)));
volunteerRouter.post("/invites/accept", run((u, req) => vol.acceptInvite(u, req.body?.token)));
volunteerRouter.patch("/members/:id", run((u, req) => vol.setMemberRole(u, id(req), req.body)));
volunteerRouter.post("/volunteers", run((u, req) => vol.addVolunteer(u, req.body), 201));
volunteerRouter.patch("/volunteers/:id", run((u, req) => vol.updateVolunteer(u, id(req), req.body)));
volunteerRouter.post("/projects", run((u, req) => vol.createProject(u, req.body), 201));
volunteerRouter.get("/projects/:id", run(async (u, req) => ({ ...(await vol.projectDetail(u, id(req))), facts: await vol.projectFacts(id(req)) })));
volunteerRouter.patch("/projects/:id", run((u, req) => vol.updateProject(u, id(req), req.body)));
volunteerRouter.post("/projects/:id/plan", run((u, req) => vol.planProject(u, id(req))));
volunteerRouter.post("/projects/:id/publish", run((u, req) => vol.requestPublish(u, id(req))));
volunteerRouter.post("/projects/:id/status", run((u, req) => vol.setProjectStatus(u, id(req), req.body)));
volunteerRouter.post("/projects/:id/report", run((u, req) => vol.createReport(u, id(req)), 201));
volunteerRouter.post("/tasks", run((u, req) => vol.saveTask(u, null, req.body), 201));
volunteerRouter.patch("/tasks/:id", run((u, req) => vol.saveTask(u, id(req), req.body)));
volunteerRouter.delete("/tasks/:id", run((u, req) => vol.deleteTask(u, id(req))));
volunteerRouter.post("/registrations", run((u, req) => vol.setRegistration(u, req.body)));
volunteerRouter.post("/match", run((u, req) => vol.matchVolunteers(u, req.body)));
volunteerRouter.post("/assignments", run((u, req) => vol.assign(u, req.body), 201));
volunteerRouter.patch("/assignments/:id", run((u, req) => vol.setAssignment(u, id(req), req.body)));
volunteerRouter.post("/resources", run((u, req) => vol.saveResource(u, null, req.body), 201));
volunteerRouter.patch("/resources/:id", run((u, req) => vol.saveResource(u, id(req), req.body)));
volunteerRouter.delete("/resources/:id", run((u, req) => vol.deleteResource(u, id(req))));
volunteerRouter.post("/messages", run((u, req) => vol.saveMessage(u, null, req.body), 201));
volunteerRouter.patch("/messages/:id", run((u, req) => vol.saveMessage(u, id(req), req.body)));
volunteerRouter.post("/messages/:id/submit", run((u, req) => vol.requestSend(u, id(req))));
volunteerRouter.post("/messages/:id/cancel", run((u, req) => vol.cancelMessage(u, id(req))));
volunteerRouter.post("/attendance", run((u, req) => vol.staffAttendance(u, req.body)));
volunteerRouter.post("/updates", run((u, req) => vol.fieldUpdate(u, req.body), 201));
volunteerRouter.post("/updates/:id/resolve", run((u, req) => vol.resolveUpdate(u, id(req), req.body)));
volunteerRouter.post("/evidence", run((u, req) => vol.submitEvidence(u, req.body), 201));
volunteerRouter.post("/evidence/:id/review", run((u, req) => vol.reviewEvidence(u, id(req), req.body)));
volunteerRouter.get("/evidence/:id/file", async (req, res, next) => {
  try {
    const f = await vol.evidenceFile(req.user!.id, id(req));
    const buf = await readStoredFile(f.storageKey);
    // Uploads come from other people: only plain images open in the page, everything else is a download.
    const image = /^image\/(png|jpe?g|webp|gif)$/.test(f.mimeType);
    res.setHeader("Content-Type", image ? f.mimeType : "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Disposition", `${image ? "inline" : "attachment"}; filename="${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
    res.send(buf);
  } catch (e) { next(e); }
});
volunteerRouter.get("/playbooks", run(async (u) => { await vol.access(u); return { playbooks: await ensureVolPlaybooks(u) }; }));

// ---------- the volunteer's own side ----------
volunteerRouter.get("/me", run(async (u) => ({ ...(await vol.me(u)), computer: await hasComputerAccess(u) })));
volunteerRouter.post("/me/register", run((u, req) => vol.meRegister(u, req.body), 201));
volunteerRouter.post("/me/projects/:id/withdraw", run((u, req) => vol.meWithdraw(u, id(req))));
volunteerRouter.post("/me/projects/:id/check-in", run((u, req) => vol.meAttendance(u, id(req), false)));
volunteerRouter.post("/me/projects/:id/check-out", run((u, req) => vol.meAttendance(u, id(req), true)));
volunteerRouter.patch("/me/profiles/:id", run((u, req) => vol.meProfile(u, id(req), req.body)));
volunteerRouter.post("/me/assignments/:id", run((u, req) => vol.meRespond(u, id(req), req.body)));
volunteerRouter.post("/me/evidence", run((u, req) => vol.meReport(u, req.body), 201));
volunteerRouter.post("/me/updates", run((u, req) => vol.meUpdate(u, req.body), 201));
volunteerRouter.post("/me/feedback", run((u, req) => vol.meFeedback(u, req.body)));
