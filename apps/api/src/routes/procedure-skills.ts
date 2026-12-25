import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";
import { approveProcedureSkillVersion, controlledTestProcedureSkillVersion, createProcedureSkillDraft, createProcedureSkillVersion, draftProcedureSkillFromRun, getProcedureSkillDetail, listProcedureSkills, publishProcedureSkillVersion, recordProcedureSkillRun, rollbackProcedureSkill, setProcedureSkillStatus, validateProcedureSkillVersion } from "../lib/procedure-skills.js";

import { getHarnessLessons, improveProcedureSkill } from "../lib/harness2.js";

export const procedureSkillsRouter = Router();

const stepSchema = z.object({
  id: z.string().trim().max(64).optional(),
  kind: z.string().trim().max(40).optional().default("tool"),
  title: z.string().trim().max(240).optional().default("Step"),
  tool: z.string().trim().max(120).optional(),
  inputs: z.record(z.string(), z.unknown()).optional().default({}),
  requiresApproval: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000).optional().default(""),
}).strict();

const draftSchema = z.object({
  name: z.string().trim().min(1).max(240),
  description: z.string().trim().min(1).max(5000),
  instructions: z.string().trim().max(20000).optional().default(""),
  inputs: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  prerequisites: z.array(z.string().trim().max(240)).optional().default([]),
  toolRequirements: z.array(z.string().trim().max(120)).optional().default([]),
  steps: z.array(stepSchema).optional().default([]),
  sourceType: z.string().trim().max(32).optional(),
  sourceId: z.string().trim().max(64).optional(),
  provenance: z.record(z.string(), z.unknown()).optional().default({}),
}).strict();

const versionSchema = draftSchema.omit({name:true, sourceType:true, sourceId:true}).partial().extend({
  description: z.string().trim().max(5000).optional(),
  steps: z.array(stepSchema).optional().default([]),
}).strict();

const fromRunSchema = z.object({
  runType: z.enum(["agent","workflow"]),
  runId: z.string().trim().min(1).max(64),
  name: z.string().trim().max(240).optional(),
}).strict();

const rollbackSchema = z.object({ version: z.number().int().min(1) }).strict();
const statusSchema = z.object({ status: z.enum(["active","disabled","deprecated"]) }).strict();
const runSchema = z.object({ status: z.enum(["succeeded","failed"]), skillVersion: z.number().int().min(1).optional(), sourceRunId: z.string().trim().max(64).optional(), note: z.string().trim().max(2000).optional(), error: z.string().trim().max(2000).optional(), metadata: z.record(z.string(), z.unknown()).optional().default({}) }).strict();

const improveSchema = z.object({ version: z.number().int().min(1).optional(), k: z.number().int().min(1).max(5).optional() }).strict();
procedureSkillsRouter.get("/harness2/lessons", requireAuth, async (req,res,next)=>{ try { res.json(await getHarnessLessons(req.user!.id)); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/improve", requireAuth, validateBody(improveSchema), async (req,res,next)=>{ try { res.json({ improvement: await improveProcedureSkill(req.user!.id, String(req.params.id), req.body as any) }); } catch(err){ next(err);} });
procedureSkillsRouter.get("/", requireAuth, async (req,res,next)=>{ try { res.json({ skills: await listProcedureSkills(req.user!.id) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/", requireAuth, validateBody(draftSchema), async (req,res,next)=>{ try { const out = await createProcedureSkillDraft(req.user!.id, req.body as any); res.status(201).json(out); } catch(err){ next(err);} });
procedureSkillsRouter.post("/from-run", requireAuth, validateBody(fromRunSchema), async (req,res,next)=>{ try { const out = await draftProcedureSkillFromRun(req.user!.id, req.body as any); res.status(201).json(out); } catch(err){ next(err);} });
procedureSkillsRouter.get("/:id", requireAuth, async (req,res,next)=>{ try { res.json(await getProcedureSkillDetail(req.user!.id, String(req.params.id))); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/versions", requireAuth, validateBody(versionSchema), async (req,res,next)=>{ try { const out = await createProcedureSkillVersion(req.user!.id, String(req.params.id), req.body as any); res.status(201).json({ version: out }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/versions/:version/validate", requireAuth, async (req,res,next)=>{ try { res.json({ version: await validateProcedureSkillVersion(req.user!.id, String(req.params.id), Number(req.params.version)) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/versions/:version/test", requireAuth, async (req,res,next)=>{ try { res.json({ version: await controlledTestProcedureSkillVersion(req.user!.id, String(req.params.id), Number(req.params.version)) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/versions/:version/approve", requireAuth, async (req,res,next)=>{ try { res.json({ version: await approveProcedureSkillVersion(req.user!.id, String(req.params.id), Number(req.params.version)) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/versions/:version/publish", requireAuth, async (req,res,next)=>{ try { res.json({ version: await publishProcedureSkillVersion(req.user!.id, String(req.params.id), Number(req.params.version)) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/rollback", requireAuth, validateBody(rollbackSchema), async (req,res,next)=>{ try { res.json(await rollbackProcedureSkill(req.user!.id, String(req.params.id), (req.body as any).version)); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/status", requireAuth, validateBody(statusSchema), async (req,res,next)=>{ try { res.json({ skill: await setProcedureSkillStatus(req.user!.id, String(req.params.id), (req.body as any).status) }); } catch(err){ next(err);} });
procedureSkillsRouter.post("/:id/runs", requireAuth, validateBody(runSchema), async (req,res,next)=>{ try { const out = await recordProcedureSkillRun(req.user!.id, String(req.params.id), req.body as any); res.status(201).json({ run: out }); } catch(err){ next(err);} });
