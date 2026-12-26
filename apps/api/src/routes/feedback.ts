import { createHash, timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { feedback, userPreferences } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

// Preliminary feedback: signed-in users and judges send testimonials, issues and ideas (optional screenshot);
// the owner reads everything on /?feedback with FEEDBACK_ADMIN_KEY.
export const feedbackRouter = Router();
const KINDS = ["testimonial", "issue", "idea", "other"] as const;
const MAX_IMAGE = 2 * 1024 * 1024;
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });

// The screenshot must really be a PNG / JPEG / WEBP (checked by its first bytes, not by the name the browser sent).
export function checkImage(dataUrl: string): { type: string; b64: string } {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw bad("image_invalid", "The screenshot must be a PNG, JPG or WEBP image.");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_IMAGE) throw bad("image_too_large", "The screenshot is larger than 2 MB. Please send a smaller image.");
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const webp = buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP";
  const real = png ? "image/png" : jpg ? "image/jpeg" : webp ? "image/webp" : null;
  if (!real || real !== m[1]) throw bad("image_invalid", "The screenshot is not a valid PNG, JPG or WEBP image.");
  return { type: real, b64: m[2] };
}

// How a testimonial is labelled on the public page. "Company" means a logo, not a person's photo.
export const SHOW_AS = ["Tax agent", "CA professional", "Company"] as const;
const submitSchema = z.object({
  showAs: z.enum(SHOW_AS).optional(),
  audience: z.enum(["user", "judge"]).optional().default("user"),
  kind: z.enum(KINDS),
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().max(200).refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email, or leave it empty").optional().default(""),
  phone: z.string().trim().max(40).regex(/^[+()\d\s-]*$/, "Phone can contain digits, spaces, +, - and brackets").optional().default(""),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  message: z.string().trim().min(3, "Please write a few words").max(5000),
  page: z.string().trim().max(60).optional().default(""),
  mayPublish: z.boolean().optional().default(false),
  image: z.string().max(Math.ceil(MAX_IMAGE * 1.4) + 100).nullable().optional(),
  profileUrl: z.string().trim().max(300).optional().default(""),
}).strict();

// Any https link can be saved (Google, a website, LinkedIn...). Only Google links are read on the server to get a name.
const PROFILE_HOSTS = ["share.google", "google.com", "www.google.com", "goo.gl", "maps.app.goo.gl"];
export const isGoogleLink = (u: URL) => PROFILE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
export function profileLink(raw: string): URL | null {
  if (!raw) return null;
  let u: URL; try { u = new URL(raw); } catch { throw bad("profile_invalid", "The profile link is not a valid web address."); }
  if (u.protocol !== "https:") throw bad("profile_invalid", "The profile link must start with https://");
  return u;
}
// The identity a share link points to: the name Google searched for (the link lands on a search), else the page title unless it is generic.
export function profileIdentity(finalUrl: string, html: string): string {
  const q = new URL(finalUrl).searchParams.get("q");
  const t = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ?? html.match(/<title>([^<]+)<\/title>/i);
  const title = (t?.[1] ?? "").replace(/\s*[-|·]\s*(Google|Google Search|Google Profile).*$/i, "").replace(/&amp;/g, "&").trim();
  const generic = /^(google( search)?|google profile)?$/i.test(title);
  return (q || (generic ? "" : title)).replace(/&amp;/g, "&").trim().slice(0, 120);
}
// Reads the public name from a profile link. Returns "" when the page cannot be read: the typed name is used then.
export async function readProfileName(u: URL): Promise<string> {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(8000), redirect: "follow", headers: { "User-Agent": "HelmUI-testimonial/1.0" } });
    if (!PROFILE_HOSTS.some((h) => new URL(r.url).hostname.endsWith(h))) return "";
    return profileIdentity(r.url, (await r.text()).slice(0, 200_000));
  } catch { return ""; }
}

const dto = (r: typeof feedback.$inferSelect) => ({ id: r.id, audience: r.audience, kind: r.kind, role: r.role, name: r.name, email: r.email, phone: r.phone, rating: r.rating, message: r.message, page: r.page, mayPublish: r.mayPublish, hasImage: !!r.image, status: r.status, createdAt: r.createdAt.toISOString() });

feedbackRouter.post("/", requireAuth, validateBody(submitSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof submitSchema>;
    if (b.audience === "judge" && b.kind === "testimonial") throw bad("testimonial_users_only", "Testimonials are for users. As a judge, please choose Issue, Idea or Other.");
    const img = b.image ? checkImage(b.image) : null;
    const link = b.kind === "testimonial" ? profileLink(b.profileUrl) : null;
    const publicName = link && isGoogleLink(link) ? (await readProfileName(link)) || b.name : "";
    const [pref] = await getDb().select({ role: userPreferences.workspaceRole }).from(userPreferences).where(eq(userPreferences.userId, req.user!.id)).limit(1);
    const [row] = await getDb().insert(feedback).values({
      id: newId("fb"), userId: req.user!.id, role: b.kind === "testimonial" && b.showAs ? b.showAs : String(pref?.role ?? ""), audience: b.audience, name: b.name, email: b.email.toLowerCase(), phone: b.phone,
      kind: b.kind, rating: b.kind === "testimonial" ? (b.rating ?? null) : null, message: b.message, page: b.page, mayPublish: b.kind === "testimonial" && b.mayPublish, profileUrl: link?.href ?? "", publicName,
      image: img?.b64 ?? null, imageType: img?.type ?? null, userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300),
    }).returning();
    res.status(201).json({ feedback: dto(row) });
  } catch (e) { next(e); }
});

// Public: testimonials the consultant agreed to publish. Only the public name and role; no email, phone, link or account.
feedbackRouter.get("/public/testimonials", async (_req, res, next) => {
  try {
    const rows = await getDb().select({ name: feedback.name, publicName: feedback.publicName, role: feedback.role, rating: feedback.rating, message: feedback.message, createdAt: feedback.createdAt, image: feedback.image, imageType: feedback.imageType, profileUrl: feedback.profileUrl }).from(feedback)
      .where(and(eq(feedback.kind, "testimonial"), eq(feedback.mayPublish, true))).orderBy(desc(feedback.createdAt)).limit(100);
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ testimonials: rows.map((r) => ({ name: r.publicName || r.name, role: r.role.replace(/_/g, " "), rating: r.rating, message: r.message, date: r.createdAt.toISOString().slice(0, 10), photo: r.image && r.imageType ? `data:${r.imageType};base64,${r.image}` : null, link: r.profileUrl || null })) });
  } catch (e) { next(e); }
});

// What this signed-in account sent (demo accounts are shared, so the email typed in the form narrows it down).
feedbackRouter.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const email = String(req.query.email ?? "").trim().toLowerCase();
    const rows = await getDb().select().from(feedback).where(and(eq(feedback.userId, req.user!.id), email ? eq(feedback.email, email) : sql`true`)).orderBy(desc(feedback.createdAt)).limit(20);
    res.json({ feedback: rows.map(dto) });
  } catch (e) { next(e); }
});

// Owner deletes their own feedback or testimonial. A deleted testimonial also leaves the public page (it reads the same rows).
feedbackRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const [gone] = await getDb().delete(feedback).where(and(eq(feedback.id, String(req.params.id)), eq(feedback.userId, req.user!.id))).returning({ id: feedback.id });
    if (!gone) throw bad("feedback_not_found", "That item was not found on your account.", 404);
    res.status(204).end();
  } catch (e) { next(e); }
});

// ---------- owner results (key-protected, no account needed) ----------
const digest = (v: string) => createHash("sha256").update(v).digest();
function requireAdminKey(req: Request) {
  const key = env.FEEDBACK_ADMIN_KEY ?? "";
  if (key.length < 12) throw bad("feedback_admin_off", "The feedback results page is off. Set FEEDBACK_ADMIN_KEY (12+ characters) in apps/api/.env and restart the API.", 503);
  const given = String(req.headers["x-feedback-key"] ?? "");
  if (!given || !timingSafeEqual(digest(given), digest(key))) throw bad("feedback_key_invalid", "Wrong feedback key.", 401);
}
feedbackRouter.get("/admin", async (req, res, next) => {
  try {
    requireAdminKey(req);
    const kind = KINDS.includes(String(req.query.kind) as any) ? String(req.query.kind) : null;
    const audience = ["user", "judge"].includes(String(req.query.audience)) ? String(req.query.audience) : null;
    const rows = await getDb().select().from(feedback).where(and(kind ? eq(feedback.kind, kind) : sql`true`, audience ? eq(feedback.audience, audience) : sql`true`)).orderBy(desc(feedback.createdAt)).limit(500);
    const all = await getDb().select({ kind: feedback.kind, status: feedback.status, rating: feedback.rating, audience: feedback.audience }).from(feedback);
    const rated = all.filter((r) => r.rating != null);
    res.json({
      feedback: rows.map(dto),
      summary: { total: all.length, users: all.filter((r) => r.audience === "user").length, judges: all.filter((r) => r.audience === "judge").length, new: all.filter((r) => r.status === "new").length, byKind: Object.fromEntries(KINDS.map((k) => [k, all.filter((r) => r.kind === k).length])), averageRating: rated.length ? Math.round(10 * rated.reduce((a, r) => a + r.rating!, 0) / rated.length) / 10 : null, ratings: rated.length },
    });
  } catch (e) { next(e); }
});
// Spreadsheet copy of every entry (no images). Cells starting with = + - @ get a leading ' so Excel never runs them as formulas.
export function toCsv(rows: Record<string, unknown>[]): string {
  const cell = (v: unknown) => { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; };
  const cols = ["createdAt", "audience", "kind", "rating", "status", "name", "email", "phone", "role", "page", "mayPublish", "hasImage", "message", "id"];
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}
feedbackRouter.get("/admin/export.csv", async (req, res, next) => {
  try {
    requireAdminKey(req);
    const rows = await getDb().select().from(feedback).orderBy(desc(feedback.createdAt));
    res.setHeader("Content-Type", "text/csv; charset=utf-8"); res.setHeader("Content-Disposition", `attachment; filename="helmui-feedback-${new Date().toISOString().slice(0, 10)}.csv"`); res.setHeader("Cache-Control", "private, no-store");
    res.send("\ufeff" + toCsv(rows.map(dto))); // BOM so Excel reads names in any language correctly
  } catch (e) { next(e); }
});
// Data for improving the product (sent to models for future development): feedback and testimonials, without email or phone.
feedbackRouter.get("/admin/export.jsonl", async (req, res, next) => {
  try {
    requireAdminKey(req);
    const rows = await getDb().select().from(feedback).orderBy(desc(feedback.createdAt));
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8"); res.setHeader("Content-Disposition", `attachment; filename="helmui-feedback-${new Date().toISOString().slice(0, 10)}.jsonl"`); res.setHeader("Cache-Control", "private, no-store");
    res.send(rows.map((r) => JSON.stringify({ id: r.id, createdAt: r.createdAt.toISOString(), kind: r.kind, audience: r.audience, role: r.role, page: r.page, rating: r.rating, status: r.status, message: r.message, hasImage: !!r.image, ...(r.kind === "testimonial" && r.mayPublish ? { publicName: r.publicName || r.name, publicLink: r.profileUrl || null, consentToPublish: true } : {}) })).join("\n") + "\n");
  } catch (e) { next(e); }
});
feedbackRouter.get("/admin/:id/image", async (req, res, next) => {
  try {
    requireAdminKey(req);
    const [r] = await getDb().select({ image: feedback.image, imageType: feedback.imageType }).from(feedback).where(eq(feedback.id, String(req.params.id))).limit(1);
    if (!r?.image) throw bad("not_found", "No screenshot on this feedback.", 404);
    res.setHeader("Content-Type", r.imageType ?? "application/octet-stream"); res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Cache-Control", "private, no-store");
    res.send(Buffer.from(r.image, "base64"));
  } catch (e) { next(e); }
});
feedbackRouter.patch("/admin/:id", validateBody(z.object({ status: z.enum(["new", "reviewed", "planned", "done"]) }).strict()), async (req, res, next) => {
  try {
    requireAdminKey(req);
    const [r] = await getDb().update(feedback).set({ status: req.body.status }).where(eq(feedback.id, String(req.params.id))).returning();
    if (!r) throw bad("not_found", "Feedback not found.", 404);
    res.json({ feedback: dto(r) });
  } catch (e) { next(e); }
});
