import { createHmac, randomBytes } from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { eduAssignments, eduClasses, eduEnrollments, eduIntegrations, eduStudents } from "../db/schema.js";
import { integrationsFor, sameSecret } from "./edu-channels.js";
import { bad, logEdu, openSubmissions, type EduStudent } from "./edu-core.js";
import { newId } from "./ids.js";
import { enqueueJob } from "./jobs.js";
import { assertPublicUrl } from "./net-guard.js";

// School system sync, opted into per teacher. Out: signed webhook and/or a contact upsert in HubSpot, Salesforce or Zoho. In: signed roster.
export const PROVIDERS = ["hubspot", "salesforce", "zoho"] as const;
type Provider = (typeof PROVIDERS)[number];
export const providerReady = (p: string) => Boolean(p === "hubspot" ? env.HUBSPOT_TOKEN : p === "salesforce" ? env.SALESFORCE_TOKEN && env.SALESFORCE_INSTANCE_URL : p === "zoho" && env.ZOHO_TOKEN);
export const newSyncSecret = () => `whsec_${randomBytes(24).toString("hex")}`;
export const sign = (secret: string, body: string | Buffer) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

/** Call after a roster change. Queued, so a slow or broken school system never blocks the teacher. */
export async function queueSync(userId: string, studentIds: string[]) {
  const c = await integrationsFor(userId); if (!studentIds.length) return;
  if (c.syncUrl && c.syncSecret) await enqueueJob({ userId, kind: "edu.sync", payload: { studentIds }, maxAttempts: 5 });
  if (providerReady(c.crmProvider)) await enqueueJob({ userId, kind: "edu.crm", payload: { studentIds }, maxAttempts: 5 });
}
const retry = (m: string) => Object.assign(new Error(m), { retryable: true });
async function load(job: any) { // always the newest state, so a late retry cannot bring old details back
  const ids = (job.payload?.studentIds ?? []) as string[]; if (!ids.length) return [];
  return getDb().select().from(eduStudents).where(and(eq(eduStudents.userId, job.userId), inArray(eduStudents.id, ids)));
}
export async function handleSync(job: any) {
  const c = await integrationsFor(job.userId); if (!c.syncUrl || !c.syncSecret) return { skipped: true, reason: "sync_off" };
  await assertPublicUrl(c.syncUrl); const students = await load(job);
  const enrolled = students.length ? await getDb().select({ studentId: eduEnrollments.studentId, name: eduClasses.name }).from(eduEnrollments).innerJoin(eduClasses, eq(eduClasses.id, eduEnrollments.classId)).where(and(inArray(eduEnrollments.studentId, students.map((s) => s.id)), eq(eduEnrollments.status, "active"), ne(eduClasses.status, "draft"))) : [];
  const body = JSON.stringify({ event: "students.updated", sentAt: new Date().toISOString(), students: students.map((s) => ({ id: s.id, name: s.name, email: s.email, phone: s.phone, guardianName: s.guardianName, guardianEmail: s.guardianEmail, guardianPhone: s.guardianPhone, status: s.status, contactConsent: s.contactConsent, updatedAt: s.updatedAt.toISOString(), classes: enrolled.filter((e) => e.studentId === s.id).map((e) => e.name) })) });
  const r = await fetch(c.syncUrl, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(15_000), body, headers: { "Content-Type": "application/json", "X-Helm-Event": "students.updated", "X-Helm-Signature": sign(c.syncSecret, body), "Idempotency-Key": String(job.id) } }).catch((e) => { throw retry(`School system not reachable: ${e?.message || e}`); });
  if (r.status >= 500 || r.status === 429) throw retry(`School system answered ${r.status}`);
  if (!r.ok) await logEdu(job.userId, "School system rejected the update", `It answered ${r.status}; not tried again.`, { sync: "rejected" }, "attention");
  return { delivered: r.ok, status: r.status, students: students.length };
}

// ---------- contact upsert. Helm never deletes a contact there. ----------
function crmRequest(p: Provider, s: EduStudent): { url: string; method: string; auth: string; body: unknown } | null {
  const [first, ...rest] = s.name.trim().split(/\s+/); const last = rest.join(" ") || first; const about = `Student in Helm (${s.status}). Guardian: ${s.guardianName || "not given"}`;
  if (p === "hubspot") return s.email ? { url: `${env.HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/upsert`, method: "POST", auth: `Bearer ${env.HUBSPOT_TOKEN}`, body: { inputs: [{ idProperty: "email", id: s.email, properties: { email: s.email, firstname: first, lastname: rest.join(" "), phone: s.phone } }] } } : null;
  // Salesforce needs one external id field added by the admin: Contact.Helm_Student_Id__c (text, unique).
  if (p === "salesforce") return { url: `${env.SALESFORCE_INSTANCE_URL!.replace(/\/$/, "")}/services/data/v60.0/sobjects/Contact/Helm_Student_Id__c/${encodeURIComponent(s.id)}`, method: "PATCH", auth: `Bearer ${env.SALESFORCE_TOKEN}`, body: { FirstName: rest.length ? first : null, LastName: last, Email: s.email || null, Phone: s.phone || null, Description: about } };
  return s.email ? { url: `${env.ZOHO_API_BASE}/crm/v6/Contacts/upsert`, method: "POST", auth: `Zoho-oauthtoken ${env.ZOHO_TOKEN}`, body: { data: [{ First_Name: rest.length ? first : undefined, Last_Name: last, Email: s.email, Phone: s.phone || undefined, Description: about }], duplicate_check_fields: ["Email"] } } : null;
}
export async function handleCrm(job: any) {
  const p = (await integrationsFor(job.userId)).crmProvider as Provider; if (!providerReady(p)) return { skipped: true, reason: "provider_off" };
  let delivered = 0; const problems: string[] = [];
  for (const s of await load(job)) {
    const q = crmRequest(p, s); if (!q) { problems.push(`${s.name}: no email`); continue; }
    const r = await fetch(q.url, { method: q.method, redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json", Authorization: q.auth }, body: JSON.stringify(q.body) }).catch((e) => { throw retry(`${p} not reachable: ${e?.message || e}`); });
    if (r.status >= 500 || r.status === 429) throw retry(`${p} answered ${r.status}`); // an upsert, so repeating earlier students is safe
    const j: any = await r.json().catch(() => ({})); const err = j?.data?.[0]?.status === "error" ? j.data[0].message : r.status === 207 ? j?.errors?.[0]?.message ?? "partly rejected" : null;
    if (r.ok && !err) delivered++; else problems.push(`${s.name}: ${err || j?.message || j?.[0]?.message || r.status}`);
  }
  if (problems.length) await logEdu(job.userId, `${p}: ${problems.length} student(s) not synced`, problems.join("; "), { sync: "rejected", provider: p }, "attention");
  return { delivered, problems: problems.length };
}

// ---------- incoming roster ----------
const mail = z.string().trim().toLowerCase().email().max(320);
const incoming = z.object({ sentAt: z.string().datetime({ offset: true }), students: z.array(z.object({ email: mail, name: z.string().trim().min(1).max(200), phone: z.string().trim().max(40).optional(), guardianName: z.string().trim().max(200).optional(), guardianEmail: mail.optional(), guardianPhone: z.string().trim().max(40).optional(), status: z.enum(["active", "inactive"]).optional(), classes: z.array(z.string().trim().max(200)).max(50).optional() })).min(1).max(500) });
export async function importFromSchoolSystem(ownerId: string, raw: Buffer | undefined, signature: string, body: unknown) {
  const { syncSecret } = await integrationsFor(ownerId);
  if (!raw || !syncSecret || !sameSecret(signature, sign(syncSecret, raw))) throw bad("invalid_signature", "Invalid webhook signature", 401);
  const parsed = incoming.safeParse(body); if (!parsed.success) throw bad("validation_error", "Invalid roster", 400, parsed.error.flatten());
  const b = parsed.data; if (Math.abs(Date.now() - Date.parse(b.sentAt)) > 5 * 60_000) throw bad("stale_request", "sentAt must be within 5 minutes of now.", 401); // an old copy cannot be replayed
  const classes = await getDb().select().from(eduClasses).where(and(eq(eduClasses.userId, ownerId), eq(eduClasses.status, "active"))); const unknown = new Set<string>(); const joined = new Map<string, string[]>(); let added = 0, updated = 0, enrolled = 0;
  await getDb().transaction(async (tx) => {
    for (const { classes: names, ...s } of b.students) {
      const [cur] = await tx.select().from(eduStudents).where(and(eq(eduStudents.userId, ownerId), eq(eduStudents.email, s.email))).limit(1);
      const id = cur?.id ?? newId("estu"); if (cur) { await tx.update(eduStudents).set({ ...s, updatedAt: new Date() }).where(eq(eduStudents.id, id)); updated++; } else { await tx.insert(eduStudents).values({ ...s, id, userId: ownerId }); added++; } // consent and notes stay the teacher's
      for (const n of names ?? []) { const c = classes.find((x) => x.name.toLowerCase() === n.toLowerCase()); if (!c) { unknown.add(n); continue; } if ((await tx.insert(eduEnrollments).values({ id: newId("eenr"), userId: ownerId, classId: c.id, studentId: id }).onConflictDoNothing().returning()).length) { enrolled++; joined.set(c.id, [...(joined.get(c.id) ?? []), id]); } }
    }
  });
  if (joined.size) for (const a of await getDb().select().from(eduAssignments).where(and(inArray(eduAssignments.classId, [...joined.keys()]), eq(eduAssignments.status, "published")))) await openSubmissions(a, joined.get(a.classId)!); // new students get the open assignments
  await logEdu(ownerId, "Students updated by the school system", `${added} added, ${updated} updated, ${enrolled} enrolled${unknown.size ? `. Unknown classes: ${[...unknown].join(", ")}` : ""}`, { sync: "inbound" }, unknown.size ? "attention" : "done");
  return { added, updated, enrolled, unknownClasses: [...unknown] };
}
export async function saveIntegrations(userId: string, patch: Partial<typeof eduIntegrations.$inferInsert>) {
  await getDb().insert(eduIntegrations).values({ ...patch, userId, updatedAt: new Date() }).onConflictDoUpdate({ target: eduIntegrations.userId, set: { ...patch, updatedAt: new Date() } });
}
