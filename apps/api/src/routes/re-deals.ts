import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, reDeals } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

export const reDealsRouter = Router();
export const DEAL_STAGES = ["qualified","viewing","offer","negotiation","agreement","won","lost"] as const;
const base = {
  title: z.string().trim().min(1).max(300),
  clientName: z.string().trim().max(200).optional(),
  propertyId: z.string().trim().max(64).nullable().optional(),
  leadId: z.string().trim().max(64).nullable().optional(),
  stage: z.enum(DEAL_STAGES).optional(),
  valueAed: z.number().int().nonnegative().nullable().optional(),
  commissionAed: z.number().int().nonnegative().nullable().optional(),
  currency: z.string().trim().max(12).optional(),
  notes: z.string().max(5000).optional(),
  expectedCloseAt: z.string().datetime().nullable().optional(),
  closedAt: z.string().datetime().nullable().optional(),
};
const createSchema = z.object(base).strict();
const patchSchema = z.object({ ...base, title: base.title.optional() }).strict();
function dto(r: typeof reDeals.$inferSelect) {
  return { id:r.id,title:r.title,clientName:r.clientName,propertyId:r.propertyId??null,leadId:r.leadId??null,stage:r.stage,valueAed:r.valueAed??null,commissionAed:r.commissionAed??null,currency:r.currency,notes:r.notes,expectedCloseAt:r.expectedCloseAt?.toISOString()??null,closedAt:r.closedAt?.toISOString()??null,createdAt:r.createdAt.toISOString(),updatedAt:r.updatedAt.toISOString() };
}
async function log(userId:string,title:string,detail:string,id:string){ await getDb().insert(activityEntries).values({id:newId("act"),userId,title,detail,status:"info",taskId:null,actionId:null,metadata:{kind:"re_deal",dealId:id}}); }

reDealsRouter.get("/", requireAuth, async (req,res,next)=>{ try {
  const rows = await getDb().select().from(reDeals).where(eq(reDeals.userId, req.user!.id)).orderBy(desc(reDeals.updatedAt)).limit(500);
  const deals = rows.map(dto);
  const totalValue = deals.reduce((s,d)=>s+(d.valueAed||0),0);
  const wonValue = deals.filter(d=>d.stage==='won').reduce((s,d)=>s+(d.valueAed||0),0);
  const pipelineValue = deals.filter(d=>!['won','lost'].includes(d.stage)).reduce((s,d)=>s+(d.valueAed||0),0);
  res.json({ deals, stats:{ total:deals.length, totalValue, wonValue, pipelineValue, won:deals.filter(d=>d.stage==='won').length, lost:deals.filter(d=>d.stage==='lost').length } });
} catch(e){ next(e); }});

reDealsRouter.post("/", requireAuth, validateBody(createSchema), async (req,res,next)=>{ try {
  const b=req.body as z.infer<typeof createSchema>; const userId=req.user!.id;
  const [row] = await getDb().insert(reDeals).values({ id:newId("deal"), userId, title:b.title, clientName:b.clientName??"", propertyId:b.propertyId??null, leadId:b.leadId??null, stage:b.stage??"qualified", valueAed:b.valueAed??null, commissionAed:b.commissionAed??null, currency:b.currency??"AED", notes:b.notes??"", expectedCloseAt:b.expectedCloseAt?new Date(b.expectedCloseAt):null, closedAt:b.closedAt?new Date(b.closedAt):null }).returning();
  await log(userId, `Deal created · ${row.title}`, row.clientName || row.stage, row.id);
  res.status(201).json({ deal: dto(row) });
} catch(e){ next(e); }});

reDealsRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req,res,next)=>{ try {
  const b=req.body as z.infer<typeof patchSchema>; const userId=req.user!.id;
  const [prev] = await getDb().select().from(reDeals).where(and(eq(reDeals.id,String(req.params.id)), eq(reDeals.userId,userId))).limit(1);
  if(!prev) throw new AppError({code:"not_found",message:"Deal not found",status:404,retryable:false});
  const set:any = { ...b, updatedAt:new Date() };
  if(b.expectedCloseAt !== undefined) set.expectedCloseAt = b.expectedCloseAt ? new Date(b.expectedCloseAt) : null;
  if(b.closedAt !== undefined) set.closedAt = b.closedAt ? new Date(b.closedAt) : null;
  const [row] = await getDb().update(reDeals).set(set).where(and(eq(reDeals.id,prev.id), eq(reDeals.userId,userId))).returning();
  if(b.stage && b.stage !== prev.stage) await log(userId, `Deal stage · ${row.title}`, `${prev.stage} → ${row.stage}`, row.id);
  res.json({ deal: dto(row) });
} catch(e){ next(e); }});

reDealsRouter.delete("/:id", requireAuth, async (req,res,next)=>{ try {
  const userId=req.user!.id;
  const [row] = await getDb().delete(reDeals).where(and(eq(reDeals.id,String(req.params.id)), eq(reDeals.userId,userId))).returning();
  if(!row) throw new AppError({code:"not_found",message:"Deal not found",status:404,retryable:false});
  await log(userId, `Deal removed · ${row.title}`, "", row.id);
  res.json({ ok:true });
} catch(e){ next(e); }});
