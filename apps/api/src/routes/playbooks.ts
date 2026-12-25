import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { ensureTaxPlaybooks } from "./tax-notices.js";
import { getDb } from "../db/client.js";
import { playbookVersions, playbooks, workflowRuns } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { cacheDel, cacheGet, cacheSet, playbookCacheKey } from "../lib/playbook-cache.js";
import { provenanceDto, withProvenance } from "../lib/provenance.js";

export const playbooksRouter = Router();

const stepKindSchema = z.enum(["desktop", "browser", "api", "script", "file", "condition", "approval", "email_send"]);
const emailStepInputSchema = z.object({
  to: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]).optional(),
  recipient: z.string().trim().min(1).optional(),
  recipients: z.array(z.string().trim().min(1)).min(1).optional(),
  cc: z.union([z.string().trim(), z.array(z.string().trim())]).optional(),
  bcc: z.union([z.string().trim(), z.array(z.string().trim())]).optional(),
  subject: z.string().trim().min(1).max(500).optional(),
  body: z.string().max(20000).optional(),
  text: z.string().max(20000).optional(),
  draftId: z.string().trim().min(1).optional(),
  mailDraftId: z.string().trim().min(1).optional(),
}).passthrough();

const stepSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  kind: stepKindSchema,
  title: z.string().trim().min(1).max(240),
  inputs: z.record(z.string(), z.unknown()).optional().default({}),
  dependsOn: z.array(z.string().trim().min(1).max(64)).optional().default([]),
  successCriteria: z.string().trim().max(2000).optional().default(""),
  errorPolicy: z.enum(["fail", "continue", "retry"]).optional().default("fail"),
  requiresApproval: z.boolean().optional().default(false),
  evidence: z.array(z.record(z.string(), z.unknown())).optional().default([]),
}).strict().superRefine((step, ctx) => {
  if (step.kind !== "email_send") return;
  const input = emailStepInputSchema.parse(step.inputs || {});
  const to = normalizeStringList(input.to ?? input.recipient ?? input.recipients);
  const subject = String(input.subject || "").trim();
  const body = String(input.body || input.text || "").trim();
  const draftId = String(input.draftId || input.mailDraftId || "").trim();
  if (!draftId && (!to.length || !subject || !body)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "email_send requires draftId or to+subject+body" });
  }
});

const createPlaybookSchema = z.object({
  name: z.string().trim().min(1).max(240),
  description: z.string().trim().max(5000).optional().default(""),
  steps: z.array(stepSchema).max(100).optional().default([]),
}).strict();

const patchPlaybookSchema = z.object({
  name: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(["active", "archived"]).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "At least one field is required" });

const createVersionSchema = z.object({
  name: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(["draft", "published"]).optional().default("draft"),
  steps: z.array(stepSchema).min(1).max(100),
}).strict();

function normalizeStringList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x || "").trim()).filter(Boolean);
  if (typeof v === "string") return v.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}

function stepDto(s: any, i: number) {
  return {
    id: typeof s?.id === "string" && s.id ? s.id : `step_${i + 1}`,
    kind: s?.kind,
    title: s?.title ?? "",
    inputs: s?.inputs && typeof s.inputs === "object" ? s.inputs : {},
    dependsOn: Array.isArray(s?.dependsOn) ? s.dependsOn : [],
    successCriteria: typeof s?.successCriteria === "string" ? s.successCriteria : "",
    errorPolicy: s?.errorPolicy ?? "fail",
    requiresApproval: !!s?.requiresApproval,
    evidence: Array.isArray(s?.evidence) ? s.evidence : [],
    metadata: s?.metadata && typeof s.metadata === "object" && !Array.isArray(s.metadata) ? s.metadata : {},
  };
}

function versionDto(row: typeof playbookVersions.$inferSelect) {
  const steps = Array.isArray(row.steps) ? row.steps : [];
  const metadata = row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? row.metadata : {};
  return {
    id: row.id,
    playbookId: row.playbookId,
    version: row.version,
    name: row.name,
    description: row.description || "",
    status: row.status,
    steps: steps.map((s, i) => stepDto(s, i)),
    metadata,
    provenance: provenanceDto(metadata),
    createdAt: row.createdAt.toISOString(),
  };
}

function playbookDto(row: typeof playbooks.$inferSelect, latest?: typeof playbookVersions.$inferSelect | null) {
  const metadata = row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? row.metadata : {};
  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    status: row.status,
    latestVersion: row.latestVersion,
    metadata,
    provenance: provenanceDto(metadata),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    latest: latest ? versionDto(latest) : null,
  };
}

async function getOwnedPlaybook(userId: string, id: string) {
  const [row] = await getDb().select().from(playbooks).where(and(eq(playbooks.id, id), eq(playbooks.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Playbook not found", status: 404, retryable: false });
  return row;
}

// Auto-runner: run the latest published version every N minutes (null turns it off).
const scheduleSchema = z.object({ everyMinutes: z.number().int().min(1).max(10080).nullable() }).strict();
playbooksRouter.put("/:id/schedule", requireAuth, validateBody(scheduleSchema), async (req, res, next) => {
  try { const { setPlaybookSchedule } = await import("../lib/playbook-schedule.js"); res.json({ schedule: await setPlaybookSchedule(req.user!.id, String(req.params.id), (req.body as any).everyMinutes) }); } catch (err) { next(err); }
});

playbooksRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    await ensureTaxPlaybooks(userId);
    const key = `${playbookCacheKey(userId)}:list`;
    const cached = cacheGet<any>(key);
    if (cached) return res.json(cached);
    const rows = await getDb().select().from(playbooks).where(eq(playbooks.userId, userId)).orderBy(desc(playbooks.updatedAt)).limit(200);
    const versions = rows.length ? await getDb().select().from(playbookVersions).where(eq(playbookVersions.userId, userId)).orderBy(desc(playbookVersions.version)) : [];
    const latest = new Map<string, typeof playbookVersions.$inferSelect>();
    for (const v of versions) if (!latest.has(v.playbookId)) latest.set(v.playbookId, v);
    const payload = { playbooks: rows.map((p) => playbookDto(p, latest.get(p.id))) };
    cacheSet(key, payload, 30_000);
    res.json(payload);
  } catch (err) { next(err); }
});

playbooksRouter.post("/", requireAuth, validateBody(createPlaybookSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createPlaybookSchema>;
    const now = new Date();
    const id = newId("pb");
    const steps = body.steps.map((s, i) => stepDto({ ...s, id: s.id || newId("pbs") }, i));
    const versionNum = steps.length ? 1 : 0;
    const pbMeta = withProvenance({}, { origin: "manual", createdBy: userId });
    const verMeta = withProvenance({}, { origin: "manual", createdBy: userId });
    await getDb().insert(playbooks).values({ id, userId, name: body.name, description: body.description || "", status: "active", latestVersion: versionNum, metadata: pbMeta, createdAt: now, updatedAt: now });
    let ver: typeof playbookVersions.$inferSelect | null = null;
    if (steps.length) {
      const v = { id: newId("pbv"), playbookId: id, userId, version: 1, name: body.name, description: body.description || "", status: "draft" as const, steps, metadata: verMeta, createdAt: now };
      await getDb().insert(playbookVersions).values(v);
      ver = v as any;
    }
    const [row] = await getDb().select().from(playbooks).where(eq(playbooks.id, id)).limit(1);
    cacheDel(playbookCacheKey(userId));
    res.status(201).json({ playbook: playbookDto(row!, ver) });
  } catch (err) { next(err); }
});

playbooksRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const [latest] = pb.latestVersion > 0
      ? await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, pb.latestVersion))).limit(1)
      : [];
    res.json({ playbook: playbookDto(pb, latest || null) });
  } catch (err) { next(err); }
});

playbooksRouter.patch("/:id", requireAuth, validateBody(patchPlaybookSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const body = req.body as z.infer<typeof patchPlaybookSchema>;
    const patch: Partial<typeof playbooks.$inferInsert> = { updatedAt: new Date() };
    if (body.name !== undefined) patch.name = body.name;
    if (body.description !== undefined) patch.description = body.description;
    if (body.status !== undefined) patch.status = body.status;
    await getDb().update(playbooks).set(patch).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    const [row] = await getDb().select().from(playbooks).where(eq(playbooks.id, pb.id)).limit(1);
    const [latest] = row!.latestVersion > 0
      ? await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, row!.latestVersion))).limit(1)
      : [];
    cacheDel(playbookCacheKey(userId));
    res.json({ playbook: playbookDto(row!, latest || null) });
  } catch (err) { next(err); }
});

playbooksRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    await getDb().delete(playbooks).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    cacheDel(playbookCacheKey(userId));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

playbooksRouter.get("/:id/versions", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const rows = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId))).orderBy(desc(playbookVersions.version)).limit(100);
    res.json({ versions: rows.map(versionDto) });
  } catch (err) { next(err); }
});

playbooksRouter.post("/:id/versions", requireAuth, validateBody(createVersionSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const body = req.body as z.infer<typeof createVersionSchema>;
    const now = new Date();
    const version = pb.latestVersion + 1;
    const steps = body.steps.map((s, i) => stepDto({ ...s, id: s.id || newId("pbs") }, i));
    const pbMeta = withProvenance(pb.metadata, { origin: (pb.metadata as any)?.origin || "manual", createdBy: (pb.metadata as any)?.createdBy || userId });
    const verMeta = withProvenance({}, { origin: (pbMeta as any).origin || "manual", createdBy: userId, sourcePlaybookId: pb.id, sourceVersion: pb.latestVersion || null });
    const row = { id: newId("pbv"), playbookId: pb.id, userId, version, name: body.name || pb.name, description: body.description ?? pb.description ?? "", status: body.status || "draft", steps, metadata: verMeta, createdAt: now };
    await getDb().insert(playbookVersions).values(row as any);
    await getDb().update(playbooks).set({ latestVersion: version, updatedAt: now, name: body.name || pb.name, description: body.description ?? pb.description }).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    cacheDel(playbookCacheKey(userId));
    res.status(201).json({ version: versionDto(row as any) });
  } catch (err) { next(err); }
});

playbooksRouter.get("/:id/versions/:version", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const versionNum = Number(req.params.version);
    if (!Number.isInteger(versionNum) || versionNum < 1) throw new AppError({ code: "validation_error", message: "Invalid version", status: 400, retryable: false });
    const [row] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, versionNum))).limit(1);
    if (!row) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
    res.json({ version: versionDto(row) });
  } catch (err) { next(err); }
});

playbooksRouter.post("/:id/versions/:version/publish", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const versionNum = Number(req.params.version);
    if (!Number.isInteger(versionNum) || versionNum < 1) throw new AppError({ code: "validation_error", message: "Invalid version", status: 400, retryable: false });
    const [row] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, versionNum))).limit(1);
    if (!row) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
    const now = new Date();
    await getDb().update(playbookVersions).set({ status: "published" } as any).where(and(eq(playbookVersions.id, row.id), eq(playbookVersions.userId, userId)));
    await getDb().update(playbooks).set({ updatedAt: now }).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    const [updated] = await getDb().select().from(playbookVersions).where(eq(playbookVersions.id, row.id)).limit(1);
    cacheDel(playbookCacheKey(userId));
    res.json({ version: versionDto(updated!), published: true });
  } catch (err) { next(err); }
});

playbooksRouter.delete("/:id/versions/:version", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const versionNum = Number(req.params.version);
    if (!Number.isInteger(versionNum) || versionNum < 1) throw new AppError({ code: "validation_error", message: "Invalid version", status: 400, retryable: false });
    const [row] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, versionNum))).limit(1);
    if (!row) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
    await getDb().delete(playbookVersions).where(and(eq(playbookVersions.id, row.id), eq(playbookVersions.userId, userId)));
    const [latest] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId))).orderBy(desc(playbookVersions.version)).limit(1);
    await getDb().update(playbooks).set({ latestVersion: latest?.version || 0, updatedAt: new Date() }).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    cacheDel(playbookCacheKey(userId));
    res.json({ ok: true, id: row.id, version: versionNum });
  } catch (err) { next(err); }
});

playbooksRouter.get("/:id/graph", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const pb = await getOwnedPlaybook(userId, String(req.params.id));
    const qv = req.query.version ? Number(req.query.version) : (pb.latestVersion || 0);
    if (!Number.isInteger(qv) || qv < 1) return res.json({ graph: { playbookId: pb.id, version: null, nodes: [], edges: [] } });
    const [ver] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, qv))).limit(1);
    if (!ver) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
    const steps = (Array.isArray(ver.steps) ? ver.steps : []).map((s:any,i:number)=>stepDto(s,i));
    const nodes = steps.map((s, i) => ({
      id: s.id,
      kind: s.kind,
      title: s.title,
      visual: s.kind === "desktop" || s.kind === "browser",
      order: i,
      status: "pending",
    }));
    const edges: any[] = [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]!;
      const deps = Array.isArray(s.dependsOn) && s.dependsOn.length ? s.dependsOn : (i > 0 ? [steps[i-1]!.id] : []);
      for (const dep of deps) if (steps.some((x) => x.id === dep)) edges.push({ id: `${dep}->${s.id}`, from: dep, to: s.id, kind: Array.isArray(s.dependsOn) && s.dependsOn.length ? "dependsOn" : "order" });
    }
    res.json({ graph: { playbookId: pb.id, version: ver.version, name: ver.name, status: ver.status, nodes, edges, backendOnly: nodes.every((n:any)=>!n.visual) } });
  } catch (err) { next(err); }
});
