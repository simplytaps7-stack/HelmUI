import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, lt, lte, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actions, activityEntries, calendarEventsCache, mailMessages, playbooks, playbookVersions, reLeads, sbDeals, sbRecords, sbServices, sbTeamMembers, tasks, users } from "../db/schema.js";
import { createApproval } from "./channels.js";
import { newId } from "./ids.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";
import { classifyReply, firstName, fmtWhen, leadCapture, leadDraftMessage, leadMatchServices, notify, parseLeadText, runRef, stripQuoted } from "./sb-lead-tools.js";
import { LEAD_PLAYBOOKS, LEAD_TOOLS, type SbPlaybook, type SbTool, step } from "./sb-lead-workflows.js";
import { actorFor, DAY, err, getLead, getLeadSettings, isOpen, leadDto, listLeads, money, updateLead } from "./sb-leads.js";

// Business operations behind the 12 small-business workflows (S1-S12): invoices, proposals, suppliers, contracts, tasks, inbox, reports.
// Records live in sb_records. Sums are calculated here, never by the AI model. Emails wait for approval.

type Rec = typeof sbRecords.$inferSelect;
const id = z.string().trim().min(1).max(64), text = z.string().max(8000);
const iso = (d: Date) => d.toISOString().slice(0, 10), round = (n: number) => Math.round(n * 100) / 100;
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);
const log = (userId: string, title: string, detail: string, recordId?: string) => getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status: "info", taskId: null, actionId: null, metadata: { kind: "sb_ops", recordId, by: "ai" } });

/* ---------- facts from text: "client: Acme, items: Website x1 @ 1200; Hosting x12 @ 20, tax: 5%, due: 14 days" ---------- */
export function facts(t: string): Record<string, string> {
  const out: Record<string, string> = {}, ms = [...t.matchAll(/(?:^|[,;\n]\s*)([a-z][a-z /_-]{0,24}?)\s*[:=](?!\/)\s*/gi)];
  ms.forEach((m, i) => { const v = t.slice(m.index! + m[0].length, ms[i + 1]?.index ?? t.length).replace(/[\s,;]+$/, "").trim(); if (v) out[m[1]!.trim().toLowerCase().replace(/[^a-z]+/g, "_")] = v; });
  const email = t.match(/[^\s,;:<>]+@[^\s,;<>]+\.[a-z]{2,}/i)?.[0]; if (email) out.email ??= email;
  return out;
}
const strip = (t: string) => t.replace(/^\s*(?:run|execute|\/?workflow)\s+s\d{1,2}\b[^:,]*?(?:\bfor\b|:|$)\s*/i, "").trim();
export function amountOf(v: string | undefined): number | null {
  const m = v?.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").match(/(\d+(?:\.\d+)?)\s*(k|m|million)?\b/);
  return m ? round(Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] ? 1e6 : 1)) : null;
}
export function dateOf(v: string | undefined, now = new Date()): Date | null {
  if (!v) return null;
  const t = v.trim().toLowerCase(), rel = t.match(/^(?:in\s+)?(\d{1,3})\s*(days?|weeks?)/), d = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/), wd = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].findIndex((x) => t.includes(x));
  if (d) { const x = new Date(`${d[1]}T12:00:00Z`); return Number.isNaN(x.getTime()) || iso(x) !== d[1] ? null : x; }
  if (rel) return new Date(now.getTime() + Number(rel[1]) * (rel[2]![0] === "w" ? 7 : 1) * DAY);
  if (/^today/.test(t)) return now; if (/^tomorrow/.test(t)) return new Date(now.getTime() + DAY);
  return wd >= 0 ? new Date(now.getTime() + ((wd - now.getUTCDay() + 6) % 7 + 1) * DAY) : null;
}
export type Item = { name: string; qty: number; price: number };
export function itemsOf(v: string | undefined): Item[] {
  return (v ?? "").split(";").flatMap((p) => { const m = p.trim().match(/^(.+?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?\s*(?:@|=)\s*(.+)$/i), price = amountOf(m?.[3]); return m && price != null ? [{ name: m[1]!.trim().slice(0, 200), qty: Number(m[2] ?? 1), price }] : []; });
}
export function totals(items: Item[], taxPct: number) {
  const subtotal = round(items.reduce((t, i) => t + round(i.qty * i.price), 0)), tax = round((subtotal * taxPct) / 100);
  return { subtotal, taxPct, tax, total: round(subtotal + tax) };
}

/* ---------- records ---------- */
const KINDS = ["invoice", "proposal", "quote", "contract", "report", "exception"] as const;
async function getRec(userId: string, recordId: string, kind?: string) {
  const [r] = await getDb().select().from(sbRecords).where(and(eq(sbRecords.id, recordId), eq(sbRecords.userId, userId), kind ? eq(sbRecords.kind, kind) : undefined)).limit(1);
  if (!r) throw err("not_found", "Record not found", 404);
  return r;
}
const recs = (userId: string, kind: string, ...where: (ReturnType<typeof eq> | undefined)[]) => getDb().select().from(sbRecords).where(and(eq(sbRecords.userId, userId), eq(sbRecords.kind, kind), ...where)).orderBy(desc(sbRecords.updatedAt)).limit(1000);
export const recDto = (r: Rec) => ({ id: r.id, kind: r.kind, title: r.title, status: r.status, leadId: r.leadId, dueAt: r.dueAt?.toISOString() ?? null, ...r.data, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });
const save = async (v: Omit<typeof sbRecords.$inferInsert, "id">) => (await getDb().insert(sbRecords).values({ id: newId("sbr"), ...v }).returning())[0]!;
export async function listRecords(userId: string, kind?: string) {
  if (kind && !(KINDS as readonly string[]).includes(kind)) throw err("validation_error", `Kind must be one of ${KINDS.join(", ")}`);
  return (await getDb().select().from(sbRecords).where(and(eq(sbRecords.userId, userId), kind ? eq(sbRecords.kind, kind) : undefined)).orderBy(desc(sbRecords.updatedAt)).limit(500)).map(recDto);
}
/** An email that belongs to a record. Only proposals follow the marketing opt-out: a client who said STOP still gets their invoice. When it was sent, the record gets `after` as its status. */
async function emailCard(userId: string, r: Rec, to: string, title: string, subject: string, body: string, after: string, key: string | null, tag: string) {
  if (!z.string().email().safeParse(to).success) throw err("email_required", `Add an email address first, for example "email: name@example.com".`);
  const card = await createApproval(userId, "email.send", title, { to: [to], cc: [], bcc: [], subject: subject.slice(0, 300), body, preparedBy: "helm", recordId: r.id, recordStatus: after, ...(r.kind === "proposal" && r.leadId ? { leadId: r.leadId } : {}), ...runRef(key) }, `action_sbop_${hash(`${userId}:${r.id}:${tag}:${body}`)}`);
  return { status: card.status, preview: body, ...(card.status === "awaiting_review" || card.status === "succeeded" ? { action: card } : {}), note: "Waiting for approval. Nothing has been sent." };
}
/** Called after an approved email that belongs to a record went out. */
export async function onRecordSent(userId: string, data: Record<string, unknown>) {
  if (typeof data.recordId !== "string") return;
  const [r] = await getDb().update(sbRecords).set({ ...(data.recordStatus ? { status: String(data.recordStatus) } : {}), data: sql`${sbRecords.data} || ${JSON.stringify({ sentAt: new Date().toISOString() })}::jsonb`, updatedAt: new Date() }).where(and(eq(sbRecords.id, data.recordId), eq(sbRecords.userId, userId), notInArray(sbRecords.status, ["paid", "accepted"]))).returning();
  if (r?.kind === "proposal" && r.leadId) await updateLead(await actorFor(userId), r.leadId, { stage: "negotiation", nextAction: "Follow up on the proposal", nextFollowUpAt: new Date(Date.now() + 3 * DAY).toISOString() }, "ai").catch(() => null);
}
async function findClient(userId: string, f: Record<string, string>, leadId?: string) {
  if (leadId) return getLead(await actorFor(userId), leadId);
  const name = (f.client ?? f.customer ?? f.name ?? "").toLowerCase(), leads = await listLeads(await actorFor(userId), 1000), byMail = f.email ? leads.filter((l) => l.email.toLowerCase() === f.email!.toLowerCase()) : [], hits = byMail.length ? byMail : name ? leads.filter((l) => l.name.toLowerCase() === name) : [];
  return hits.length === 1 ? hits[0]! : null;
}

/* ---------- S1 onboarding ---------- */
const CHECKLIST = ["Agree the scope and dates", "Send the agreement for signature", "Collect documents and access", "Set up billing", "Book the kick-off meeting"];
async function clientOnboard(userId: string, input: unknown, key: string | null) {
  const b = z.object({ text: text.optional(), leadId: id.optional() }).strict().parse(input), t = strip(b.text ?? ""), f = facts(t), known = await findClient(userId, f, b.leadId);
  const p = parseLeadText(t), got = known ? { lead: leadDto(known), duplicate: true } : await leadCapture(userId, { name: f.client ?? f.name ?? p.name, email: f.email ?? p.email, phone: f.phone ?? p.phone, interest: f.service ?? f.interest ?? p.interest, source: p.source, message: t.slice(0, 2000) }), lead = got.lead;
  const missing = [!lead.email && "email", !lead.phone && "phone", !lead.interest && "service"].filter(Boolean) as string[], made = [];
  for (const [i, c] of [...missing.map((m) => `Get ${m}`), ...CHECKLIST].entries()) made.push(await addTask(userId, `onboard:${lead.id}:${c}`, `${lead.name}: ${c.charAt(0).toLowerCase()}${c.slice(1)}`, new Date(Date.now() + (i + 1) * DAY), { leadId: lead.id }));
  const m: any = await leadDraftMessage(userId, { leadId: lead.id, ...(lead.email ? { channel: "email" } : {}), subject: "Welcome! Here is what happens next", body: `Hi ${firstName(lead.name)},\n\nWelcome, and thank you for choosing us${lead.interest ? ` for ${lead.interest}` : ""}. The next steps:\n${CHECKLIST.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n\nJust reply here if you have a question.` }, key ?? `onboard:${lead.id}`);
  return { lead, existing: got.duplicate, missing, tasksCreated: made.filter((x) => x.created).length, checklist: CHECKLIST, message: { status: m.status, reasons: m.reasons ?? [] }, ...(m.action ? { action: m.action } : {}) };
}

/* ---------- S4 proposals, S5 invoices ---------- */
const itemSchema = z.object({ name: z.string().trim().min(1).max(200), qty: z.number().positive().max(1e6).default(1), price: z.number().min(0).max(1e9) }).strict();
const lines = (items: Item[], cur: string) => items.map((i) => `- ${i.name}${i.qty === 1 ? "" : ` x${i.qty}`}: ${money(round(i.qty * i.price), cur)}`).join("\n");
const sum = (t: ReturnType<typeof totals>, cur: string) => `${t.tax ? `Subtotal: ${money(t.subtotal, cur)}\nTax (${t.taxPct}%): ${money(t.tax, cur)}\n` : ""}Total: ${money(t.total, cur)}`;
const docSchema = z.object({ text: text.optional(), leadId: id.optional(), client: z.string().trim().max(200).optional(), email: z.string().trim().max(320).optional(), items: z.array(itemSchema).max(100).optional(), taxPct: z.number().min(0).max(100).optional(), dueInDays: z.number().int().min(0).max(365).optional(), number: z.string().trim().max(40).optional() }).strict();
async function docInput(userId: string, input: unknown) {
  const b = docSchema.parse(input), t = strip(b.text ?? ""), f = facts(t), cfg = await getLeadSettings(userId), lead = await findClient(userId, { ...f, ...(b.client ? { client: b.client } : {}), ...(b.email ? { email: b.email } : {}) }, b.leadId);
  let items: Item[] = b.items ?? itemsOf(f.items ?? f.item); const amount = amountOf(f.amount ?? f.total ?? f.price);
  if (!items.length && amount != null) items = [{ name: f.for ?? f.work ?? f.service ?? lead?.interest ?? "Services", qty: 1, price: amount }];
  const taxPct = b.taxPct ?? amountOf(f.tax ?? f.vat) ?? cfg.taxPct;
  if (taxPct > 100) throw err("tax_invalid", 'Give the tax as a percentage, for example "tax: 5%".');
  return { b, f, cfg, lead, items, taxPct, client: lead?.name ?? b.client ?? f.client ?? f.customer ?? f.name ?? "", email: b.email ?? f.email ?? lead?.email ?? "" };
}
async function proposalPrepare(userId: string, input: unknown, key: string | null) {
  const d = await docInput(userId, input), cur = d.cfg.currency; let items = d.items, from = "given";
  if (!d.lead) throw err("client_required", 'Name a saved client, for example "run S4: client: Omar Khan, items: Website @ 1200".');
  if (!items.length) { // prices from the owner's own service list, never invented
    const ids = (await leadMatchServices(userId, { leadId: d.lead.id, limit: 1 })).matches.map((m) => m.id);
    items = (ids.length ? await getDb().select().from(sbServices).where(and(eq(sbServices.userId, userId), inArray(sbServices.id, ids))) : []).filter((s) => s.price).map((s) => ({ name: s.name, qty: 1, price: s.price! })); from = "service list";
  }
  if (!items.length) throw err("items_required", 'Give the items and prices, for example "items: Website x1 @ 1200; Hosting x12 @ 20", or add your services with prices.');
  const t = totals(items, d.taxPct), missing = [!d.email && "client email", !d.lead.interest && "what the client needs"].filter(Boolean);
  const r = await save({ userId, kind: "proposal", title: `Proposal for ${d.lead.name}`, status: "draft", leadId: d.lead.id, dueAt: new Date(Date.now() + 14 * DAY), data: { items, ...t, currency: cur, client: d.lead.name, email: d.email, pricesFrom: from } });
  await log(userId, `Proposal prepared · ${d.lead.name}`, sum(t, cur), r.id);
  const m = d.email ? await emailCard(userId, r, d.email, `Send the proposal to ${d.lead.name}`, `Proposal${d.lead.interest ? `: ${d.lead.interest}` : ""}`, `Hi ${firstName(d.lead.name)},\n\nHere is our proposal${d.lead.interest ? ` for ${d.lead.interest}` : ""}:\n\n${lines(items, cur)}\n\n${sum(t, cur)}\n\nIt is valid until ${iso(r.dueAt!)}. Reply to accept it or to ask a question.`, "sent", key, "send") : { status: "not_prepared", note: "Add the client's email to send it." };
  return { proposal: recDto(r), missing, ...m };
}
export async function invoiceCreate(userId: string, input: unknown) {
  const d = await docInput(userId, input), cur = d.cfg.currency;
  if (!d.client) throw err("client_required", 'Name the client, for example "client: Acme, items: Website x1 @ 1200, email: pay@acme.com".');
  if (!d.items.length) throw err("items_required", 'Give the items and prices, for example "items: Website x1 @ 1200; Hosting x12 @ 20".');
  const due = d.b.dueInDays != null ? new Date(Date.now() + d.b.dueInDays * DAY) : d.f.due ? dateOf(d.f.due) : new Date(Date.now() + 14 * DAY);
  if (!due) throw err("due_invalid", 'I could not read the due date. Try "due: 14 days" or "due: 2027-01-31".');
  const t = totals(d.items, d.taxPct);
  if (t.total <= 0) throw err("total_invalid", "The invoice total must be more than zero.");
  const r = await getDb().transaction(async (tx) => { // one number at a time per owner
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sb_invoice:${userId}`}))`);
    const all = await tx.select({ n: sql<string>`${sbRecords.data}->>'number'` }).from(sbRecords).where(and(eq(sbRecords.userId, userId), eq(sbRecords.kind, "invoice"))), year = new Date().getUTCFullYear(), wanted = d.b.number ?? d.f.number;
    if (wanted && all.some((x) => x.n === wanted)) throw err("invoice_number_used", `Invoice ${wanted} already exists.`, 409);
    const next = Math.max(0, ...all.map((x) => Number(x.n?.match(new RegExp(`^INV-${year}-(\\d+)$`))?.[1] ?? 0))) + 1, number = wanted ?? `INV-${year}-${String(next).padStart(3, "0")}`;
    return (await tx.insert(sbRecords).values({ id: newId("sbr"), userId, kind: "invoice", title: `${number} · ${d.client}`.slice(0, 300), status: "draft", leadId: d.lead?.id ?? null, dueAt: due, data: { number, items: d.items, ...t, paid: 0, currency: cur, client: d.client, email: d.email } }).returning())[0]!;
  });
  await log(userId, `Invoice prepared · ${r.title}`, `${sum(t, cur)}\nDue ${iso(due)}`, r.id);
  return { invoice: recDto(r), missing: d.email ? [] : ["client email"], checked: `${d.items.length} item(s) add up to ${money(t.subtotal, cur)}, tax ${money(t.tax, cur)}, total ${money(t.total, cur)}` };
}
async function invoiceSend(userId: string, input: unknown, key: string | null) {
  const b = z.object({ recordId: id, email: z.string().trim().max(320).optional() }).strict().parse(input), r = await getRec(userId, b.recordId, "invoice"), d = r.data;
  if (r.status !== "draft") throw err("invoice_not_draft", `${r.title} is already ${r.status}.`, 409);
  return { recordId: r.id, ...(await emailCard(userId, r, b.email ?? d.email, `Send invoice ${d.number} to ${d.client}`, `Invoice ${d.number}`, `Hi ${firstName(d.client)},\n\nPlease find invoice ${d.number} below.\n\n${lines(d.items, d.currency)}\n\n${sum(d as any, d.currency)}\nDue: ${iso(r.dueAt!)}\n\nThank you.`, "sent", key, "send")) };
}
export async function invoicePaid(userId: string, input: unknown) {
  const b = z.object({ recordId: id.optional(), number: z.string().trim().max(40).optional(), amount: z.number().positive().max(1e10).optional(), reference: z.string().trim().min(2).max(200) }).strict().refine((x) => x.recordId || x.number, { message: "Give the invoice number" }).parse(input);
  const found = b.recordId ? await getRec(userId, b.recordId, "invoice") : (await recs(userId, "invoice", sql`${sbRecords.data}->>'number' = ${b.number}`))[0];
  if (!found) throw err("not_found", `Invoice ${b.number} not found`, 404);
  const r = await getDb().transaction(async (tx) => { // locked: two payments at once must both count
    const [cur] = await tx.select().from(sbRecords).where(eq(sbRecords.id, found.id)).for("update"), d = cur!.data, open = round(d.total - (d.paid ?? 0)), amount = b.amount ?? open;
    if (open <= 0) throw err("already_paid", `${cur!.title} is already paid.`, 409);
    if ((d.payments ?? []).some((p: any) => p.reference === b.reference)) throw err("payment_repeated", `Payment ${b.reference} is already recorded.`, 409);
    if (amount > open) throw err("amount_too_high", `Only ${money(open, d.currency)} is open on this invoice.`);
    const paid = round((d.paid ?? 0) + amount);
    return (await tx.update(sbRecords).set({ status: paid >= d.total ? "paid" : "part_paid", data: { ...d, paid, payments: [...(d.payments ?? []), { amount, reference: b.reference, at: new Date().toISOString() }] }, updatedAt: new Date() }).where(eq(sbRecords.id, found.id)).returning())[0]!;
  });
  await log(userId, `Payment recorded · ${r.title}`, `${b.reference}: ${money(r.data.paid, r.data.currency)} of ${money(r.data.total, r.data.currency)}`, r.id);
  return { invoice: recDto(r), open: round(r.data.total - r.data.paid) };
}
const unpaid = (userId: string) => recs(userId, "invoice", inArray(sbRecords.status, ["sent", "part_paid"]));
async function invoiceReminders(userId: string) {
  const late = (await unpaid(userId)).filter((r) => r.dueAt && r.dueAt < new Date()), out = [];
  for (const r of late) {
    const d = r.data, open = round(d.total - (d.paid ?? 0)), days = Math.max(1, Math.floor((Date.now() - r.dueAt!.getTime()) / DAY));
    const m: any = d.email ? await emailCard(userId, r, d.email, `Payment reminder for ${d.number} to ${d.client}`, `Reminder: invoice ${d.number}`, `Hi ${firstName(d.client)},\n\nA friendly reminder that invoice ${d.number} was due on ${iso(r.dueAt!)}. The open amount is ${money(open, d.currency)}. If you have already paid, please ignore this message.\n\nThank you.`, r.status, null, `reminder:${Math.floor(days / 7)}`) : { status: "no_email" }; // at most one per invoice and week
    out.push({ recordId: r.id, number: d.number, client: d.client, open, daysLate: days, reminder: m.status });
  }
  return { late: out.length, invoices: out };
}

/* ---------- S8 tasks ---------- */
async function addTask(userId: string, key: string, title: string, due: Date | null, input: Record<string, unknown> = {}) {
  const tid = `task_sb_${hash(`${userId}:${key}`)}`; // same item, same task: a second run never makes copies
  const made = await getDb().insert(tasks).values({ id: tid, userId, title: title.slice(0, 500), prompt: title, kind: "sb_ops", status: "scheduled", input, nextRunAt: due }).onConflictDoNothing().returning({ id: tasks.id });
  return { id: tid, title, dueAt: due?.toISOString() ?? null, created: made.length > 0 };
}
async function taskCapture(userId: string, input: unknown) {
  const b = z.object({ text }).strict().parse(input), team = await getDb().select().from(sbTeamMembers).where(eq(sbTeamMembers.userId, userId)).limit(200), out = [];
  const items = strip(b.text).split(/\n|;/).map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter((x) => x.length > 2).slice(0, 50);
  if (!items.length) throw err("tasks_required", 'List the tasks, one per line, for example "Call the printer by Friday, Sara, urgent".');
  for (const line of items) {
    const m = line.match(/\b(?:by|due|before)\s+(today|tomorrow|(?:next\s+)?\w+day|20\d{2}-\d{2}-\d{2}|in\s+\d+\s+\w+|\d+\s+(?:days?|weeks?))\b/i), due = dateOf(m?.[1]), owner = team.find((x) => new RegExp(`\\b${firstName(x.name).replace(/[^\p{L}\p{N}]/gu, "")}\\b`, "i").test(line)), high = /\b(urgent|asap|high priority|important)\b/i.test(line);
    const title = line.replace(m?.[0] ?? "\u0000", "").replace(/,?\s*\b(urgent|asap|high priority|important)\b/gi, "").replace(/\s{2,}/g, " ").replace(/[\s,]+$/, "").trim() || line;
    out.push({ ...(await addTask(userId, `task:${title.toLowerCase()}`, title, due, { owner: owner?.name ?? null, priority: high ? "high" : "normal" })), owner: owner?.name ?? null, priority: high ? "high" : "normal" });
  }
  return { created: out.filter((o) => o.created).length, alreadyThere: out.filter((o) => !o.created).length, tasks: out };
}
const CLOSED = ["done", "completed", "succeeded", "cancelled", "canceled", "failed"];
async function taskOverview(userId: string) {
  const all = await getDb().select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.nextRunAt)).limit(2000), open = all.filter((t) => !CLOSED.includes(t.status)), now = new Date(), show = (t: (typeof all)[number]) => ({ id: t.id, title: t.title, owner: (t.input as any).owner ?? null, dueAt: t.nextRunAt?.toISOString() ?? null });
  const overdue = open.filter((t) => t.nextRunAt && t.nextRunAt < now);
  return { open: open.length, overdue: overdue.map(show), next: open.filter((t) => !overdue.includes(t)).slice(0, 20).map(show), doneLast7Days: all.filter((t) => ["done", "completed", "succeeded"].includes(t.status) && t.updatedAt.getTime() > now.getTime() - 7 * DAY).length };
}

/* ---------- S7 inbox ---------- */
async function inboxTriage(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(14).default(3) }).strict().parse(input ?? {}), leads = new Map((await listLeads(await actorFor(userId), 1000)).filter((l) => l.email).map((l) => [l.email.toLowerCase(), l]));
  const rows = await getDb().select().from(mailMessages).where(and(eq(mailMessages.userId, userId), eq(mailMessages.label, "inbox"), gte(mailMessages.receivedAt, new Date(Date.now() - days * DAY)))).orderBy(desc(mailMessages.receivedAt)).limit(200), out: { messageId: string; from: string; subject: string; kind: string; unread: boolean; lead: string | null; draft: string | null }[] = [];
  for (const m of rows) {
    const body = stripQuoted(m.bodyText || m.snippet), all = `${m.subject} ${body}`, bulk = /no-?reply|newsletter|notification|mailer-daemon/i.test(m.fromEmail) || /\bunsubscribe\b/i.test(m.bodyText), lead = leads.get(m.fromEmail.toLowerCase()), intent = classifyReply(all);
    const kind = bulk ? "other" : intent === "escalate" || /\b(urgent|asap|immediately|overdue|final notice)\b/i.test(all) ? "urgent" : lead ? "client" : ["info", "meeting"].includes(intent) ? "new enquiry" : "other";
    let draft: string | null = null;
    if (kind === "new enquiry" && out.filter((o) => o.draft).length < 10) { // clients already get their draft from the reply handler
      const to = m.fromName || m.fromEmail.split("@")[0]!;
      draft = (await createApproval(userId, "email.send", `Reply to ${to}`, { to: [m.fromEmail], cc: [], bcc: [], subject: `Re: ${m.subject}`.slice(0, 300), body: `Hi ${firstName(to)},\n\nThank you for your message. I'll look at the details and get back to you shortly.`, preparedBy: "helm" }, `action_sbop_${hash(`${userId}:mail:${m.id}`)}`)).status;
    }
    out.push({ messageId: m.id, from: m.fromName || m.fromEmail, subject: m.subject, kind, unread: m.unread, lead: lead?.name ?? null, draft });
  }
  const order = ["urgent", "new enquiry", "client", "other"], count = (k: string) => out.filter((o) => o.kind === k).length;
  return { days, checked: out.length, urgent: count("urgent"), newEnquiries: count("new enquiry"), clients: count("client"), messages: out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 50), ...(rows.length ? {} : { note: "No synced emails in this period. Connect Google or sync your mail first." }) };
}

/* ---------- S9 suppliers ---------- */
async function quoteAdd(userId: string, input: unknown) {
  const t = strip(z.object({ text }).strict().parse(input).text), out = [];
  for (const line of t.split(/\n+/).filter((x) => x.trim())) {
    const f = facts(line), vendor = f.vendor ?? f.supplier, item = f.item ?? f.for;
    if (!vendor || !item) throw err("quote_details_required", 'Give the supplier and the item, one quotation per line, for example "vendor: PrintCo, item: 500 flyers, price: 120, delivery: 5 days, email: sales@printco.com".');
    const price = amountOf(f.price ?? f.amount), delivery = dateOf(f.delivery), data = { vendor, item, price, email: f.email ?? "", deliveryDays: delivery ? Math.round((delivery.getTime() - Date.now()) / DAY) : null, terms: f.terms ?? f.payment ?? "" };
    const [old] = await recs(userId, "quote", sql`lower(${sbRecords.data}->>'vendor') = ${vendor.toLowerCase()}`, sql`lower(${sbRecords.data}->>'item') = ${item.toLowerCase()}`, eq(sbRecords.status, "open"));
    const r = old ? (await getDb().update(sbRecords).set({ data: { ...old.data, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== "")) }, updatedAt: new Date() }).where(eq(sbRecords.id, old.id)).returning())[0]! : await save({ userId, kind: "quote", title: `${vendor}: ${item}`.slice(0, 300), data });
    out.push(recDto(r));
  }
  return { item: (out[0] as any)?.item ?? "", quotes: out };
}
async function vendorCompare(userId: string, input: unknown) {
  const { item } = z.object({ item: z.string().trim().min(1).max(300) }).strict().parse(input), { currency } = await getLeadSettings(userId), rows = await recs(userId, "quote", sql`lower(${sbRecords.data}->>'item') = ${item.toLowerCase()}`, eq(sbRecords.status, "open"));
  if (!rows.length) throw err("not_found", `No open quotations for "${item}".`, 404);
  const quotes = rows.map((r) => ({ recordId: r.id, vendor: r.data.vendor, price: r.data.price as number | null, deliveryDays: r.data.deliveryDays as number | null, missing: [r.data.price == null && "price", r.data.deliveryDays == null && "delivery time", !r.data.terms && "payment terms", !r.data.email && "email"].filter(Boolean) })).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || (a.deliveryDays ?? 999) - (b.deliveryDays ?? 999)), best = quotes[0]!, next = quotes[1];
  const recommendation = best.price == null ? null : { recordId: best.recordId, vendor: best.vendor, why: `Lowest price: ${money(best.price, currency)}${next?.price != null ? `, ${money(round(next.price - best.price), currency)} less than ${next.vendor}` : ""}${best.missing.length ? `. Ask for: ${best.missing.join(", ")}` : ""}` };
  return { item, quotes, recommendation, recommendedId: recommendation?.recordId ?? "", note: quotes.length < 2 ? "Only one quotation: ask for a second one to compare." : "Compared by price, then delivery time. Quality is for you to judge." };
}
async function purchaseRequest(userId: string, input: unknown, key: string | null) {
  const { recordId } = z.object({ recordId: z.string().trim().min(1, "No quotation has a price yet. Add one first.").max(64) }).strict().parse(input), r = await getRec(userId, recordId, "quote"), { currency } = await getLeadSettings(userId), d = r.data;
  if (r.status !== "open") throw err("already_ordered", `${r.title} is already ${r.status}.`, 409);
  if (d.price == null) throw err("price_required", `Add the price of ${d.vendor} first.`);
  return { recordId: r.id, ...(await emailCard(userId, r, d.email, `Order ${d.item} from ${d.vendor} for ${money(d.price, currency)}`, `Order: ${d.item}`, `Hello,\n\nWe would like to order ${d.item} for ${money(d.price, currency)}, as quoted${d.deliveryDays != null ? `, with delivery within ${d.deliveryDays} days` : ""}. Please confirm the order and the delivery date.\n\nThank you.`, "ordered", key, "order")) };
}

/* ---------- S11 contracts ---------- */
async function contractAdd(userId: string, input: unknown) {
  const t = strip(z.object({ text: text.default("") }).strict().parse(input).text), f = facts(t); if (!t) return { added: null };
  const title = f.contract ?? f.title ?? f.document ?? t.split(/[,;\n]/)[0]!.trim(), expires = dateOf(f.expires ?? f.expiry ?? f.ends ?? f.renewal), signed = /^(y|yes|true|both|signed)/i.test(f.signed ?? "");
  if ((f.expires ?? f.expiry ?? f.ends ?? f.renewal) && !expires) throw err("date_invalid", 'I could not read the end date. Use "expires: 2027-01-31".');
  const data = { party: f.party ?? f.client ?? f.with ?? "", signed, noticeDays: amountOf(f.notice) ?? 30 }, missing = [!data.party && "other party", !expires && "end date", !signed && "signature"].filter(Boolean);
  const [old] = await recs(userId, "contract", sql`lower(${sbRecords.title}) = ${title.toLowerCase()}`), v = { title: title.slice(0, 300), status: missing.length ? "incomplete" : "active", dueAt: expires, data: { ...data, missing } };
  const r = old ? (await getDb().update(sbRecords).set({ ...v, updatedAt: new Date() }).where(eq(sbRecords.id, old.id)).returning())[0]! : await save({ userId, kind: "contract", ...v });
  return { added: recDto(r), missing };
}
async function contractsExpiring(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(365).default(60) }).strict().parse(input ?? {}), rows = await recs(userId, "contract"), now = Date.now();
  const expiring = rows.filter((r) => r.dueAt && r.dueAt.getTime() < now + days * DAY).map((r) => ({ recordId: r.id, title: r.title, endsOn: iso(r.dueAt!), daysLeft: Math.ceil((r.dueAt!.getTime() - now) / DAY), decideBy: iso(new Date(r.dueAt!.getTime() - (r.data.noticeDays ?? 30) * DAY)) })).sort((a, b) => a.daysLeft - b.daysLeft), incomplete = rows.filter((r) => r.data.missing?.length).map((r) => ({ recordId: r.id, title: r.title, missing: r.data.missing }));
  for (const c of expiring) await addTask(userId, `contract:${c.recordId}:${c.endsOn}`, `Decide on renewal: ${c.title} ends ${c.endsOn}`, new Date(c.decideBy), { recordId: c.recordId });
  if (expiring.length || incomplete.length) await notify(userId, `Contracts: ${expiring.length} ending soon, ${incomplete.length} incomplete`, [...expiring.map((c) => `${c.title}: ends ${c.endsOn}`), ...incomplete.map((c) => `${c.title}: missing ${c.missing.join(", ")}`)].slice(0, 10).join("\n"), { kind: "sb_ops" });
  return { days, tracked: rows.length, expiring, incomplete };
}

/* ---------- S10 daily summary, S12 report ---------- */
export async function businessSummary(userId: string) {
  const { timezone, currency } = await getLeadSettings(userId), now = new Date(), leads = (await listLeads(await actorFor(userId), 1000)).filter(isOpen), t = await taskOverview(userId), inv = await unpaid(userId), late = inv.filter((r) => r.dueAt && r.dueAt < now), open = inv.reduce((s, r) => s + r.data.total - (r.data.paid ?? 0), 0);
  const events = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), gte(calendarEventsCache.startAt, now), lte(calendarEventsCache.startAt, new Date(now.getTime() + DAY)))).orderBy(asc(calendarEventsCache.startAt)).limit(20), [w] = await getDb().select({ n: sql<number>`count(*)::int` }).from(actions).where(and(eq(actions.userId, userId), eq(actions.status, "awaiting_review")));
  const due = leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= now), waiting = leads.filter((l) => !l.firstResponseAt && l.slaDueAt && l.slaDueAt < now);
  const summary = [`${events.length} meetings in the next 24 hours${events[0] ? `, first: ${events[0].title} (${fmtWhen(events[0].startAt!, timezone)})` : ""}.`, `${t.open} open tasks, ${t.overdue.length} overdue.`, `${leads.length} open leads: ${waiting.length} wait for a first reply, ${due.length} follow-ups due.`, `${inv.length} unpaid invoices (${money(round(open), currency)}), ${late.length} late.`, `${w!.n} items wait for your approval.`].join("\n");
  return { summary, meetings: events.map((e) => ({ title: e.title, startAt: e.startAt!.toISOString() })), tasks: { open: t.open, overdue: t.overdue.length }, leads: { open: leads.length, waiting: waiting.length, due: due.length }, invoices: { unpaid: inv.length, late: late.length, open: round(open), currency }, approvals: w!.n };
}
async function dailySummary(userId: string) { const r = await businessSummary(userId); await notify(userId, "Your business today", r.summary, { kind: "sb_ops" }); return r; }
async function metrics(userId: string, from: Date, to: Date) {
  const n = async (table: any, col: any, ...w: any[]) => (await getDb().select({ n: sql<number>`count(*)::int` }).from(table).where(and(eq(table.userId, userId), gte(col, from), lt(col, to), ...w)))[0]!.n;
  const [won] = await getDb().select({ v: sql<string>`coalesce(sum(${sbDeals.value}), 0)` }).from(sbDeals).where(and(eq(sbDeals.userId, userId), eq(sbDeals.stage, "won"), gte(sbDeals.closedAt, from), lt(sbDeals.closedAt, to)));
  const inv = (await recs(userId, "invoice")).filter((r) => r.status !== "draft"), between = (at: string | Date) => new Date(at) >= from && new Date(at) < to;
  return { newLeads: await n(reLeads, reLeads.createdAt), dealsWon: await n(sbDeals, sbDeals.closedAt, eq(sbDeals.stage, "won")), sales: Number(won!.v), invoiced: round(inv.filter((r) => between(r.createdAt)).reduce((s, r) => s + r.data.total, 0)), paid: round(inv.flatMap((r) => r.data.payments ?? []).filter((p: any) => between(p.at)).reduce((s: number, p: any) => s + p.amount, 0)), tasksDone: await n(tasks, tasks.updatedAt, inArray(tasks.status, ["done", "completed", "succeeded"])) };
}
async function businessReport(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(365).default(7) }).strict().parse(input ?? {}), to = new Date(), from = new Date(to.getTime() - days * DAY), { currency } = await getLeadSettings(userId), now = await metrics(userId, from, to), before = await metrics(userId, new Date(from.getTime() - days * DAY), from);
  const label: Record<keyof typeof now, string> = { newLeads: "New leads", dealsWon: "Deals won", sales: "Sales", invoiced: "Invoiced", paid: "Paid", tasksDone: "Tasks done" }, show = (k: string, v: number) => (["sales", "invoiced", "paid"].includes(k) ? money(v, currency) : String(v));
  const rows = (Object.keys(now) as (keyof typeof now)[]).map((k) => ({ metric: label[k], now: now[k], before: before[k], changePct: before[k] ? Math.round((100 * (now[k] - before[k])) / before[k]) : null, line: `${label[k]}: ${show(k, now[k])} (before: ${show(k, before[k])})` })), unusual = rows.filter((r) => r.changePct != null && Math.abs(r.changePct) >= 50).map((r) => `${r.metric} ${r.changePct! > 0 ? "up" : "down"} ${Math.abs(r.changePct!)}%`), body = `Business report ${iso(from)} to ${iso(to)}\n\n${rows.map((r) => r.line).join("\n")}${unusual.length ? `\n\nBig changes: ${unusual.join(", ")}` : ""}`;
  const r = await save({ userId, kind: "report", title: `Report ${iso(from)} to ${iso(to)}`, status: "draft", data: { days, rows, unusual, body } });
  return { recordId: r.id, report: body, metrics: rows, unusual, empty: Object.values(now).every((v) => !v) };
}
async function reportSend(userId: string, input: unknown, key: string | null) {
  const b = z.object({ recordId: id, to: z.string().trim().email().max(320).optional() }).strict().parse(input), r = await getRec(userId, b.recordId, "report"), [me] = await getDb().select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1), to = b.to ?? me!.email;
  return { recordId: r.id, to, ...(await emailCard(userId, r, to, `Send the business report to ${to}`, r.title, r.data.body, "sent", key, `send:${to}`)) };
}

/* ---------- registry ---------- */
const s = { type: "string" }, n = { type: "number" }, items = { type: "array", items: { type: "object", properties: { name: s, qty: n, price: n } } };
const OPS_TOOLS: SbTool[] = [
  { name: "client_onboard", description: "Save a new client, create the onboarding tasks and prepare the welcome message for approval.", risk: "medium", card: true, props: { text: s, leadId: s }, run: clientOnboard },
  { name: "proposal_prepare", description: "Prepare a priced proposal for a saved client from given items or the user's service list, and its email for approval.", risk: "medium", card: true, props: { text: s, leadId: s, client: s, email: s, items, taxPct: n }, run: proposalPrepare },
  { name: "invoice_create", description: "Create a numbered draft invoice with checked sums. Text form: client: .., items: Name x2 @ 50; .., tax: 5%, due: 14 days, email: ..", risk: "low", props: { text: s, leadId: s, client: s, email: s, items, taxPct: n, dueInDays: n, number: s }, run: invoiceCreate },
  { name: "invoice_send", description: "Prepare the email with a draft invoice for approval.", risk: "high", card: true, props: { recordId: s, email: s }, required: ["recordId"], run: invoiceSend },
  { name: "invoice_record_payment", description: "Record a payment on an invoice. Needs the payment reference; without an amount it pays the open rest.", risk: "medium", props: { recordId: s, number: s, amount: n, reference: s }, required: ["reference"], run: invoicePaid },
  { name: "invoice_reminders", description: "Prepare payment reminders for late invoices, at most one a week for each.", risk: "medium", run: invoiceReminders },
  { name: "task_capture", description: "Turn notes into tasks with owner, due date and priority, one per line. Repeats are skipped.", risk: "low", props: { text: s }, required: ["text"], run: taskCapture },
  { name: "task_overview", description: "Open, overdue and finished tasks.", risk: "low", run: taskOverview },
  { name: "inbox_triage", description: "Sort recent emails into urgent, new enquiry, client and other, and prepare replies to new enquiries.", risk: "medium", props: { days: n }, run: inboxTriage },
  { name: "vendor_quote_add", description: "Save supplier quotations, one per line: vendor: .., item: .., price: .., delivery: 5 days, email: ..", risk: "low", props: { text: s }, required: ["text"], run: quoteAdd },
  { name: "vendor_compare", description: "Compare the quotations for an item, name what is missing and recommend one.", risk: "low", props: { item: s }, required: ["item"], run: vendorCompare },
  { name: "purchase_request", description: "Prepare the order email for a quotation, for approval.", risk: "high", card: true, props: { recordId: s }, required: ["recordId"], run: purchaseRequest },
  { name: "contract_add", description: "Track a contract: contract: .., party: .., expires: 2027-01-31, notice: 30, signed: yes.", risk: "low", props: { text: s }, run: contractAdd },
  { name: "contracts_expiring", description: "Contracts ending soon or with something missing, with a renewal task for each.", risk: "low", props: { days: n }, run: contractsExpiring },
  { name: "business_summary", description: "Today's meetings, tasks, leads, invoices and approvals as a short summary.", risk: "low", run: dailySummary },
  { name: "business_report", description: "Leads, sales, invoices and tasks for a period, compared with the period before.", risk: "low", props: { days: n }, run: businessReport },
  { name: "report_send", description: "Prepare the email with a business report, for approval. Without an address it goes to the user.", risk: "high", card: true, props: { recordId: s, to: s }, required: ["recordId"], run: reportSend },
];
export const SB_TOOLS: SbTool[] = [...LEAD_TOOLS, ...OPS_TOOLS];

const P = "{{input.prompt}}", out = (sid: string, path: string) => `{{steps.${sid}.output.output.${path}}}`, find = step("resolve", "Find the client", "lead_resolve", { text: P });
const OPS_PLAYBOOKS: SbPlaybook[] = [
  { code: "S1", name: "Client onboarding", description: "Save the client, create the checklist and prepare the welcome message.", steps: [step("onboard", "Save client, tasks and welcome message (needs your approval)", "client_onboard", { text: P }), step("tasks", "Show open tasks", "task_overview")] },
  { code: "S2", name: "Client follow-up", description: "Prepare the follow-ups that are due and list what is next.", steps: [step("due", "Prepare due follow-ups", "lead_followups_run"), step("next", "Rank what is next", "lead_next_actions")] },
  { code: "S3", name: "Lead capture and qualification", description: "Save, score and answer a new lead, then plan follow-ups.", steps: LEAD_PLAYBOOKS[0]!.steps },
  { code: "S4", name: "Sales proposal", description: "Price the work and prepare the proposal.", steps: [step("proposal", "Prepare the proposal (needs your approval)", "proposal_prepare", { text: P })] },
  { code: "S5", name: "Invoice creation and tracking", description: "Create an invoice with checked sums and prepare the email.", steps: [step("invoice", "Create and check the invoice", "invoice_create", { text: P }), step("send", "Send the invoice (needs your approval)", "invoice_send", { recordId: out("invoice", "invoice.id") }), step("late", "Prepare reminders for late invoices", "invoice_reminders")] },
  { code: "S6", name: "Meeting management", description: "Book the first free slot, confirm it and prepare notes.", steps: [find, step("book", "Book and confirm (needs your approval)", "lead_book_next_meeting", { leadId: out("resolve", "leadId") }), step("prep", "Prepare the coming meetings", "meeting_prep", { hours: 48 })] },
  { code: "S7", name: "Email and WhatsApp management", description: "Sort new messages and prepare replies.", steps: [step("sort", "Sort messages and prepare replies", "inbox_triage")] },
  { code: "S8", name: "Business task management", description: "Turn notes into tasks and show what is overdue.", steps: [step("capture", "Save the tasks", "task_capture", { text: P }), step("overview", "Show progress", "task_overview")] },
  { code: "S9", name: "Vendor and supplier management", description: "Compare quotations and prepare the order.", steps: [step("quotes", "Save the quotations", "vendor_quote_add", { text: P }), step("compare", "Compare them", "vendor_compare", { item: out("quotes", "item") }), step("order", "Order from the recommended supplier (needs your approval)", "purchase_request", { recordId: out("compare", "recommendedId") })] },
  { code: "S10", name: "Daily business summary", description: "Meetings, tasks, leads and invoices in one short summary.", steps: [step("summary", "Build the summary", "business_summary")] },
  { code: "S11", name: "Document and contract management", description: "Track a contract and watch end dates.", steps: [step("add", "Save the contract", "contract_add", { text: P }), step("expiring", "Check end dates", "contracts_expiring")] },
  { code: "S12", name: "Business performance report", description: "Compare this week with the week before and prepare the email.", steps: [step("report", "Build the report", "business_report", { days: 7 }), step("send", "Send the report (needs your approval)", "report_send", { recordId: out("report", "recordId") })] },
].map((p) => ({ ...p, name: `${p.code} ${p.name}` }));
export const SB_PLAYBOOKS: SbPlaybook[] = [...OPS_PLAYBOOKS, ...LEAD_PLAYBOOKS];

/** Saves the asked workflows as normal playbooks of this user (published, editable). One that already exists is left as the user has it. */
export async function installSbPlaybooks(userId: string, codes?: string[]) {
  const wanted = SB_PLAYBOOKS.filter((p) => !codes || codes.includes(p.code)), out: { id: string; code: string; name: string; created: boolean }[] = [];
  for (const p of wanted) {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sb_playbook:${userId}:${p.code}`}))`);
      const [old] = await tx.select({ id: playbooks.id, name: playbooks.name }).from(playbooks).where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'sbCode' = ${p.code}`)).limit(1);
      if (old) return { ...old, created: false };
      const pbId = newId("pb"), metadata = { sbCode: p.code, origin: "small_business" };
      await tx.insert(playbooks).values({ id: pbId, userId, name: p.name, description: p.description, status: "active", latestVersion: 1, metadata });
      await tx.insert(playbookVersions).values({ id: newId("pbv"), playbookId: pbId, userId, version: 1, name: p.name, description: p.description, status: "published", steps: p.steps as Record<string, unknown>[], metadata });
      return { id: pbId, name: p.name, created: true };
    });
    out.push({ ...row, code: p.code });
  }
  if (out.some((o) => o.created)) cacheDel(playbookCacheKey(userId));
  return out;
}
