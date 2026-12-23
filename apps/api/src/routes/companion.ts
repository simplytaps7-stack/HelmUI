import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { reRecords } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { WORKFLOWS, addRec, addReminders, answerReminder, categoryOf, dayPlan, ensureProfile, getRec, listRecs, log, patchRec, people, personOf, saveProfile } from "../lib/companion.js";
import { alertLocation, alertOk, currentAlert, familyUpdateStart, helpAnswer, helpView } from "../lib/companion-alerts.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { addDays, localParts, nextOccurrence, zonedToUtc } from "../lib/companion-time.js";

// Helm Personal Companion: what the dashboard shows and edits. Workflows start from chat and run on /v1/workflow-runs.
export const companionRouter = Router();
// For an emergency contact without an account: the private link in the alert is the key. Reading never counts as an answer (phones preview links).
const helpBody = z.object({ token: z.string().regex(/^[\w-]{32}$/) }).strict(), helpLimit = rateLimit("companion-help", { windowMs: 60_000, max: 40 });
companionRouter.post("/help", helpLimit, validateBody(helpBody), async (req, res, next) => { try { res.json(await helpView(req.body.token)); } catch (e) { next(e); } });
companionRouter.post("/help/answer", helpLimit, validateBody(helpBody), async (req, res, next) => { try { res.json(await helpAnswer(req.body.token)); } catch (e) { next(e); } });
companionRouter.use(requireAuth);
const h = (fn: (req: any, uid: string) => Promise<unknown>, status = 200) => async (req: any, res: any, next: any) => { try { res.status(status).json(await fn(req, req.user!.id)); } catch (e) { next(e); } };
const timezone = z.string().max(64).refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz.length > 0; } catch { return false; } }, "Unknown time zone");
const phone = z.string().trim().max(30).regex(/^$|^\+?[\d ()-]{6,30}$/, "Please check the phone number");
const text = (max: number) => z.string().trim().max(max);
const need = (max: number) => text(max).min(1);

const reminderDto = (r: any) => ({ id: r.id, title: r.title, status: r.status, dueAt: r.dueAt, time: r.data.time, days: r.data.days, category: r.data.category, log: (r.data.log ?? []).slice(-14) });
const noteDto = (r: any) => ({ id: r.id, text: r.data.text, createdAt: r.createdAt });

companionRouter.get("/home", h(async (req, uid) => {
  const tz = timezone.safeParse(req.query.tz), profile = await ensureProfile(uid, tz.success ? tz.data : undefined);
  const today = localParts(new Date(), profile.timezone).date;
  const [who, reminders, notes, cases, day, tomorrow, alert] = await Promise.all([people(uid), listRecs(uid, "oa_reminder"), listRecs(uid, "oa_note"), listRecs(uid, "oa_case"), dayPlan(uid), dayPlan(uid, addDays(today, 1)), currentAlert(uid)]);
  return { profile, alert, people: who, reminders: reminders.filter((r) => r.status === "active").map(reminderDto), notes: notes.reverse().slice(0, 200).map(noteDto), today: day, tomorrow,
    cases: cases.filter((r) => ["done", "working"].includes(r.status)).reverse().slice(0, 30).map((r) => ({ id: r.id, title: r.title, status: r.status, workflow: (r.data as any).workflow, say: (r.data as any).say ?? "", runId: (r.data as any).runId ?? null, updatedAt: r.updatedAt })) };
}));
companionRouter.get("/day/:date", h(async (req, uid) => dayPlan(uid, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(req.params.date))));
companionRouter.post("/alerts/:id/ok", h(async (req, uid) => alertOk(uid, req.params.id)));
companionRouter.post("/alerts/:id/location", validateBody(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict()), h(async (req, uid) => alertLocation(uid, req.params.id, req.body)));
companionRouter.get("/catalog", h(async () => ({ workflows: WORKFLOWS.map((w) => ({ code: w.code, name: w.name, description: w.description, steps: w.steps.map((s) => s.title) })) })));

const profilePatch = z.object({ name: text(60), language: need(40), speech: z.enum(["slow", "normal"]), readAloud: z.boolean(), textSize: z.enum(["normal", "large", "xlarge"]), likes: z.array(need(80)).max(20), city: text(80), timezone,
  emergencyNumber: z.string().trim().regex(/^\+?\d{2,15}$/, "Please enter only digits"), emergencyPreauth: z.boolean(), eveningSummary: z.boolean(), shareLocation: z.boolean(), familyUpdateTime: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/), shopping: z.array(need(80)).max(60) }).partial().strict();
companionRouter.patch("/profile", validateBody(profilePatch), h(async (req, uid) => {
  const before = await ensureProfile(uid), profile = await saveProfile(uid, { ...req.body, ...(req.body.familyUpdateTime ? { lastFamilyUpdate: familyUpdateStart(req.body.familyUpdateTime, req.body.timezone ?? before.timezone) } : {}) });
  if (req.body.familyUpdateTime !== undefined) await log(uid, req.body.familyUpdateTime ? `Daily family update switched on for ${req.body.familyUpdateTime}` : "Daily family update switched off");
  if (before.timezone !== profile.timezone) for (const r of await listRecs(uid, "oa_reminder")) { // "8 in the morning" stays 8 in the morning after moving
    const d = r.data as any; if (r.status === "active" && d.days?.length) await patchRec(r, { dueAt: nextOccurrence(d.time, d.days, profile.timezone, new Date()), data: { notified: false } });
  }
  return { profile };
}));

const person = z.object({ name: need(100), relation: text(60).default(""), phone: phone.default(""), email: z.union([z.literal(""), z.string().trim().email().max(200)]).default(""), channel: z.enum(["", "sms", "whatsapp", "email"]).default(""), type: z.enum(["person", "service"]).default("person"), updates: z.boolean().default(false), emergency: z.boolean().default(false) }).strict();
const splitName = ({ name, ...data }: any) => ({ ...(name !== undefined ? { title: name } : {}), data });
companionRouter.post("/people", validateBody(person), h(async (req, uid) => { const { title, data } = splitName(req.body); const r = await addRec(uid, "oa_person", title!, data); await log(uid, `Added ${r.title} to your people`); return { person: personOf(r) }; }, 201));
// No defaults here: a partial edit must never switch a permission off or on by itself.
const personPatch = z.object({ name: need(100), relation: text(60), phone, email: person.shape.email.removeDefault(), channel: z.enum(["", "sms", "whatsapp", "email"]), type: z.enum(["person", "service"]), updates: z.boolean(), emergency: z.boolean() }).partial().strict();
companionRouter.patch("/people/:id", validateBody(personPatch), h(async (req, uid) => { const r = await patchRec(await getRec(uid, req.params.id, "oa_person"), splitName(req.body)); await log(uid, `Changed ${r.title}`, ["updates", "emergency"].filter((k) => k in req.body).map((k) => `${k === "updates" ? "Daily updates" : "Emergency contact"}: ${req.body[k] ? "yes" : "no"}`).join(", ")); return { person: personOf(r) }; }));

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), days = z.array(z.number().int().min(0).max(6)).max(7);
const reminder = z.object({ title: need(200), time, days: days.default([]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), category: text(30).optional() }).strict();
const dueFor = (b: { time: string; days: number[]; date?: string }, tz: string) => {
  const at = b.days.length || !b.date ? nextOccurrence(b.time, b.days, tz, new Date()) : zonedToUtc(b.date, b.time, tz);
  if (!at || at <= new Date()) throw new AppError({ code: "time_passed", message: "That time has already passed. Please choose a later one.", status: 400, retryable: false });
  return at;
};
companionRouter.post("/reminders", validateBody(reminder), h(async (req, uid) => { const b = req.body, p = await ensureProfile(uid); const { recs } = await addReminders(uid, b.title, [{ time: b.time, days: b.days, at: dueFor(b, p.timezone) }], b.category); return { reminder: reminderDto(recs[0]) }; }, 201));
companionRouter.put("/reminders/:id", validateBody(reminder), h(async (req, uid) => { const b = req.body, p = await ensureProfile(uid); return { reminder: reminderDto(await patchRec(await getRec(uid, req.params.id, "oa_reminder"), { title: b.title, status: "active", dueAt: dueFor(b, p.timezone), data: { time: b.time, days: b.days, category: b.category || categoryOf(b.title), notified: false } })) }; }));
companionRouter.post("/reminders/:id/respond", validateBody(z.object({ outcome: z.enum(["done", "skipped", "later"]), minutes: z.number().int().min(5).max(1440).optional() }).strict()), h(async (req, uid) => ({ reminder: reminderDto(await answerReminder(uid, req.params.id, req.body.outcome, req.body.minutes)) })));

const note = z.object({ text: need(4000) }).strict();
companionRouter.post("/notes", validateBody(note), h(async (req, uid) => ({ note: noteDto(await addRec(uid, "oa_note", req.body.text, req.body)) }), 201));
companionRouter.put("/notes/:id", validateBody(note), h(async (req, uid) => ({ note: noteDto(await patchRec(await getRec(uid, req.params.id, "oa_note"), { title: req.body.text.slice(0, 300), data: req.body })) })));
for (const [path, kind] of [["people", "oa_person"], ["reminders", "oa_reminder"], ["notes", "oa_note"]])
  companionRouter.delete(`/${path}/:id`, h(async (req, uid) => { const r = await getRec(uid, req.params.id, kind); await getDb().delete(reRecords).where(and(eq(reRecords.id, r.id), eq(reRecords.userId, uid))); await log(uid, kind === "oa_note" ? "Note deleted" : `Removed: ${r.title}`); return { ok: true }; }));
