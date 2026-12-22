// Core C1: plain-language step summaries and sources for the live step trail.
const short = (v: unknown, n = 60) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

const LABELS: Record<string, (a: any) => string> = {
  run_check: (a) => `Running check "${a.check}" on ${(a.fileIds || []).length} file(s)`,
  list_checks: () => "Looking up available checks",
  record_finding: (a) => `Recording finding: ${short(a.title)}`,
  list_findings: () => "Reading findings",
  update_finding: (a) => `Marking finding ${a.status}`,
  build_document: (a) => `Building document "${short(a.title)}"`,
  search_document_evidence: (a) => `Searching documents for "${short(a.query)}"`,
  read_email: () => "Reading an email",
  search_email: (a) => `Searching email for "${short(a.q)}"`,
  list_mail: () => "Reading inbox",
  draft_email: (a) => `Drafting email: ${short(a.subject)}`,
  send_email: (a) => `Preparing email for approval: ${short(a.subject)}`,
  propose_event: (a) => `Proposing calendar event: ${short(a.title)}`,
  create_task: (a) => `Creating task: ${short(a.title)}`,
  create_goal: (a) => `Creating goal: ${short(a.title)}`,
  list_tasks: () => "Reading tasks",
  list_goals: () => "Reading goals",
  remember: (a) => `Saving note "${short(a.key)}"`,
  track_website: (a) => `Checking website ${short(a.url)}`,
  open_browser_session: (a) => `Opening ${a.mode === "desktop" ? "desktop" : "browser"} at ${short(a.url)}`,
  browser_action: (a) => `Browser: ${a.type || a.action}${a.url ? ` ${short(a.url)}` : ""}`,
  desktop_action: (a) => `Desktop: ${a.type}${a.command ? ` (needs approval)` : ""}`,
  desktop_workflow: (a) => `Desktop recording: ${a.op}`,
  create_approval_action: (a) => `Asking approval: ${short(a.title)}`,
  show_plan: (a) => `Plan: ${short(a.title)}`,
  control_app: (a) => `Using the app: ${(a.steps || []).map((x: any) => `${x.action} ${short(x.target, 24)}`).join(" → ")}`,
};

export function toolSummary(name: string, args: any) {
  const f = LABELS[name];
  if (f) try { return f(args || {}); } catch {}
  if (name.startsWith("show_")) return `Showing ${name.slice(5).replace(/_card$/, "").replace(/_/g, " ")}`;
  return `Using ${name.replace(/_/g, " ")}`;
}

export type Source = { type: string; id: string; label?: string };

/** Which files / records / pages a tool call touched, taken from its input and output. */
export function collectSources(name: string, args: any, result: any): Source[] {
  const out: Source[] = [];
  const add = (type: string, id: unknown, label?: unknown) => {
    const s = String(id ?? "").trim(); if (!s) return;
    const hit = out.find((x) => x.type === type && x.id === s);
    if (hit) { if (!hit.label && label) hit.label = short(label, 80); return; }
    out.push({ type, id: s, ...(label ? { label: short(label, 80) } : {}) });
  };
  const a = args || {}, o = result?.output ?? result ?? {};
  for (const id of [a.fileId, ...(Array.isArray(a.fileIds) ? a.fileIds : [])]) add("file", id);
  for (const f of (o.summary?.files || [])) add("file", f.fileId, f.name);
  for (const h of (o.results || o.snippets || [])) if (h?.fileId) add("file", h.fileId, h.fileName || h.name);
  if (a.url && /^https?:/i.test(String(a.url))) add("url", a.url);
  if (name === "read_email" && a.id) add("email", a.id);
  for (const id of (o.findingIds || [])) add("finding", id);
  if (o.finding?.id) add("finding", o.finding.id, o.finding.title);
  if (o.file?.id) add("file", o.file.id, o.file.name);
  for (const id of (Array.isArray(a.findingIds) ? a.findingIds : [])) add("finding", id);
  return out.slice(0, 50);
}
