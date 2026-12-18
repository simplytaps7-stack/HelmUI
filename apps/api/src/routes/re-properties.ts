import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, reProperties } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

export const rePropertiesRouter = Router();
export const PROPERTY_STATUSES = ["available", "new_listing", "exclusive", "under_offer", "sold", "rented"] as const;
export const PROPERTY_KINDS = ["villa", "apartment", "townhouse", "penthouse", "office", "plot", "other"] as const;

const base = {
  title: z.string().trim().min(1).max(300),
  area: z.string().trim().max(200).optional(),
  priceLabel: z.string().trim().max(120).optional(),
  priceAed: z.number().int().nonnegative().nullable().optional(),
  status: z.enum(PROPERTY_STATUSES).optional(),
  kind: z.enum(PROPERTY_KINDS).optional(),
  beds: z.number().int().min(0).max(99).nullable().optional(),
  baths: z.number().int().min(0).max(99).nullable().optional(),
  sqft: z.number().int().min(0).max(10_000_000).nullable().optional(),
  description: z.string().max(5000).optional(),
  imageUrl: z.string().trim().max(2000).optional(),
};
const createSchema = z.object(base).strict();
const patchSchema = z.object({ ...base, title: base.title.optional() }).strict();

function dto(r: typeof reProperties.$inferSelect) {
  return { id: r.id, title: r.title, area: r.area, priceLabel: r.priceLabel, priceAed: r.priceAed ?? null, status: r.status, kind: r.kind, beds: r.beds ?? null, baths: r.baths ?? null, sqft: r.sqft ?? null, description: r.description, imageUrl: r.imageUrl, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}
async function log(userId:string, title:string, detail:string, id:string) {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status: "info", taskId: null, actionId: null, metadata: { kind: "re_property", propertyId: id } });
}

rePropertiesRouter.get("/", requireAuth, async (req,res,next)=>{ try {
  const rows = await getDb().select().from(reProperties).where(eq(reProperties.userId, req.user!.id)).orderBy(desc(reProperties.updatedAt)).limit(500);
  res.json({ properties: rows.map(dto) });
} catch(e){ next(e); }});

rePropertiesRouter.post("/", requireAuth, validateBody(createSchema), async (req,res,next)=>{ try {
  const b = req.body as z.infer<typeof createSchema>; const userId=req.user!.id;
  const [row] = await getDb().insert(reProperties).values({ id:newId("prop"), userId, title:b.title, area:b.area??"", priceLabel:b.priceLabel??"", priceAed:b.priceAed ?? null, status:b.status??"available", kind:b.kind??"villa", beds:b.beds??null, baths:b.baths??null, sqft:b.sqft??null, description:b.description??"", imageUrl:b.imageUrl??"" }).returning();
  await log(userId, `Property added · ${row.title}`, row.area || row.status, row.id);
  res.status(201).json({ property: dto(row) });
} catch(e){ next(e); }});

rePropertiesRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req,res,next)=>{ try {
  const b = req.body as z.infer<typeof patchSchema>; const userId=req.user!.id;
  const [prev] = await getDb().select().from(reProperties).where(and(eq(reProperties.id, String(req.params.id)), eq(reProperties.userId, userId))).limit(1);
  if(!prev) throw new AppError({code:"not_found",message:"Property not found",status:404,retryable:false});
  const [row] = await getDb().update(reProperties).set({ ...b, updatedAt:new Date() }).where(and(eq(reProperties.id, prev.id), eq(reProperties.userId, userId))).returning();
  if (b.status && b.status !== prev.status) await log(userId, `Property status · ${row.title}`, `${prev.status} → ${row.status}`, row.id);
  res.json({ property: dto(row) });
} catch(e){ next(e); }});

rePropertiesRouter.delete("/:id", requireAuth, async (req,res,next)=>{ try {
  const userId=req.user!.id;
  const [row] = await getDb().delete(reProperties).where(and(eq(reProperties.id, String(req.params.id)), eq(reProperties.userId, userId))).returning();
  if(!row) throw new AppError({code:"not_found",message:"Property not found",status:404,retryable:false});
  await log(userId, `Property removed · ${row.title}`, "", row.id);
  res.json({ ok:true });
} catch(e){ next(e); }});
