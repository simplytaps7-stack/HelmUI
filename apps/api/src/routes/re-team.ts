import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, reTeamMembers } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

export const reTeamRouter = Router();
const base = {
  name: z.string().trim().min(1).max(200),
  role: z.string().trim().max(120).optional(),
  roleTitle: z.string().trim().max(120).optional(),
  email: z.union([z.literal(""), z.string().trim().email().max(320)]).optional(),
  phone: z.string().trim().max(40).optional(),
  status: z.enum(["active","inactive","invited"]).optional(),
  access: z.enum(["agent","manager"]).optional(), // manager: sees + reassigns all of this broker's leads
  focus: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
};
const createSchema = z.object(base).strict();
const patchSchema = z.object({ ...base, name: base.name.optional() }).strict();
function dto(r: typeof reTeamMembers.$inferSelect){ return { id:r.id,name:r.name,role:r.role,roleTitle:r.role,email:r.email,phone:r.phone,status:r.status,access:r.access,focus:r.focus,notes:r.focus,createdAt:r.createdAt.toISOString(),updatedAt:r.updatedAt.toISOString() }; }
async function log(userId:string,title:string,detail:string,id:string){ await getDb().insert(activityEntries).values({id:newId("act"),userId,title,detail,status:"info",taskId:null,actionId:null,metadata:{kind:"re_team_member",memberId:id}}); }

reTeamRouter.get("/", requireAuth, async (req,res,next)=>{ try {
  const rows = await getDb().select().from(reTeamMembers).where(eq(reTeamMembers.userId, req.user!.id)).orderBy(desc(reTeamMembers.updatedAt)).limit(200);
  res.json({ members: rows.map(dto) });
} catch(e){ next(e); }});
reTeamRouter.post("/", requireAuth, validateBody(createSchema), async (req,res,next)=>{ try {
  const b=req.body as z.infer<typeof createSchema>; const userId=req.user!.id;
  const [row]=await getDb().insert(reTeamMembers).values({id:newId("tm"),userId,name:b.name,role:(b.roleTitle ?? b.role ?? ""),email:b.email??"",phone:b.phone??"",status:(b.status??"active"),access:(b.access??"agent"),focus:(b.notes ?? b.focus ?? "")}).returning();
  await log(userId, `Team member added · ${row.name}`, row.role || row.status, row.id);
  res.status(201).json({ member: dto(row) });
} catch(e){ next(e); }});
reTeamRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req,res,next)=>{ try {
  const b=req.body as z.infer<typeof patchSchema>; const userId=req.user!.id;
  const [prev]=await getDb().select().from(reTeamMembers).where(and(eq(reTeamMembers.id,String(req.params.id)), eq(reTeamMembers.userId,userId))).limit(1);
  if(!prev) throw new AppError({code:"not_found",message:"Team member not found",status:404,retryable:false});
  const patch: any = { updatedAt: new Date() };
  if (b.name !== undefined) patch.name = b.name;
  if (b.roleTitle !== undefined || b.role !== undefined) patch.role = (b.roleTitle ?? b.role ?? "");
  if (b.email !== undefined) patch.email = b.email;
  if (b.phone !== undefined) patch.phone = b.phone;
  if (b.status !== undefined) patch.status = b.status;
  if (b.access !== undefined) patch.access = b.access;
  if (b.notes !== undefined || b.focus !== undefined) patch.focus = (b.notes ?? b.focus ?? "");
  const [row]=await getDb().update(reTeamMembers).set(patch).where(and(eq(reTeamMembers.id,prev.id), eq(reTeamMembers.userId,userId))).returning();
  res.json({ member: dto(row) });
} catch(e){ next(e); }});
reTeamRouter.delete("/:id", requireAuth, async (req,res,next)=>{ try {
  const userId=req.user!.id;
  const [row]=await getDb().delete(reTeamMembers).where(and(eq(reTeamMembers.id,String(req.params.id)), eq(reTeamMembers.userId,userId))).returning();
  if(!row) throw new AppError({code:"not_found",message:"Team member not found",status:404,retryable:false});
  await log(userId, `Team member removed · ${row.name}`, "", row.id);
  res.json({ ok:true });
} catch(e){ next(e); }});
