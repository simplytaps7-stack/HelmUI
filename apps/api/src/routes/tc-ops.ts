import { NR_PLAYBOOKS, NR3_PLAYBOOK, generateDemo, workflowExample } from "./tax-notices.js";
import { Router, type Request } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { TC_PLAYBOOKS, listTc, saveTcSettings, setAuditStage, tcOpen, tcPortalSubmit, tcSettings } from "../lib/tc-ops.js";
import { tcFirm } from "./tax-notices.js";

// Tax operations (TC1-TC8): clients (entities), audits, compliance / filing / invoice cases, settings and the [you] portal step.
// Staff and roles stay on /v1/tax/firm; notices on /v1/tax/notices.
export const tcOpsRouter = Router();
const firm = (req: Request) => tcFirm(req.user!);
const caOnly = async (req: Request) => { const f = await firm(req); if (f.role === "associate") throw new AppError({ code: "forbidden", message: "Only a CA can change this — ask a CA in your firm", status: 403, retryable: false }); return f; };
tcOpsRouter.get("/cases", requireAuth, async (req, res, next) => { try { const k = String(req.query.kind ?? ""); res.json({ cases: await listTc(await firm(req), /^[a-z]{3,20}$/.test(k) ? k : undefined) }); } catch (e) { next(e); } });
tcOpsRouter.get("/clients", requireAuth, async (req, res, next) => { try { res.json({ clients: await listTc(await firm(req), "client") }); } catch (e) { next(e); } });
tcOpsRouter.post("/clients", requireAuth, validateBody(z.object({ text: z.string().trim().min(3).max(4000) }).strict()), async (req, res, next) => { try { res.status(201).json(await tcOpen(await firm(req), { kind: "client", text: req.body.text })); } catch (e) { next(e); } });
tcOpsRouter.get("/audits", requireAuth, async (req, res, next) => { try { res.json({ audits: await listTc(await firm(req), "audit") }); } catch (e) { next(e); } });
tcOpsRouter.patch("/audits/:id", requireAuth, validateBody(z.object({ stage: z.enum(["planning", "fieldwork", "review", "signed", "filed"]) }).strict()), async (req, res, next) => { try { res.json(await setAuditStage(await caOnly(req), String(req.params.id), req.body.stage)); } catch (e) { next(e); } });
tcOpsRouter.get("/catalog", requireAuth, (_req, res) => { res.json({ workflows: TC_PLAYBOOKS.map((p) => ({ code: p.code, name: p.name, description: p.description, steps: (p.steps as any[]).filter((s) => !String(s.id).endsWith("_ok")).map((s) => s.title) })) }); });
tcOpsRouter.get("/workflows/:code/example", requireAuth, async (req, res, next) => { try { res.json(await workflowExample(await firm(req), String(req.params.code))); } catch (e) { next(e); } });
tcOpsRouter.post("/demo", requireAuth, async (req, res, next) => { try { res.status(201).json(await generateDemo(await firm(req))); } catch (e) { next(e); } });
// Workflows page: every tax workflow (NR notice → reply + TC firm operations) with each step and whether it is a CA approval.
tcOpsRouter.get("/workflows", requireAuth, (_req, res) => {
  const card = (group: string) => (p: { code: string; name: string; description: string; steps: unknown[] }) => ({ code: p.code, name: p.name, description: p.description, group, steps: (p.steps as any[]).map((s) => ({ title: String(s.title), approval: s.kind === "approval" })) });
  res.json({ workflows: [...[...NR_PLAYBOOKS, NR3_PLAYBOOK].sort((a, b) => a.code.localeCompare(b.code)).map(card("Notice → reply")), ...TC_PLAYBOOKS.map(card("Firm operations"))] });
});
tcOpsRouter.get("/settings", requireAuth, async (req, res, next) => { try { res.json({ settings: await tcSettings(await firm(req)) }); } catch (e) { next(e); } });
tcOpsRouter.put("/settings", requireAuth, async (req, res, next) => { try { res.json({ settings: await saveTcSettings(await caOnly(req), req.body) }); } catch (e) { next(e); } });
tcOpsRouter.post("/portal/:actionId", requireAuth, validateBody(z.object({ value: z.string().trim().min(1).max(120) }).strict()), async (req, res, next) => { try { res.json(await tcPortalSubmit(await caOnly(req), String(req.params.actionId), req.body.value)); } catch (e) { next(e); } });
