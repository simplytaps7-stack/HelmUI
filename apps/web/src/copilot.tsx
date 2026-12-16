// @ts-nocheck
import { useCopilotReadable, useCopilotAction } from "@copilotkit/react-core";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import { api } from "./api";

const Rows = ({ title, rows }) => <div style={{ fontSize: 12, border: "1px solid #ddd", borderRadius: 8, padding: 8, margin: "4px 0" }}><b>{title}</b>{rows.slice(0, 10).map((r, i) => <div key={i}>{r}</div>)}{rows.length > 10 && <div>… {rows.length - 10} more</div>}</div>;

export function useAgentBridge() {
  const store = useStore();
  const thread = store.threads.find((t) => t.id === store.threadId) || store.threads[0];
  const activeBrowsers = (store.workspace.browsers || []).filter((b: any) => b.status !== "closed").slice(0, 5);

  // Live counts of what needs attention, so Copilot can answer "what's waiting for me?" without a call.
  const [attention, setAttention] = useState({ alerts: [], openFindings: 0 });
  useEffect(() => {
    let on = true;
    const load = () => Promise.all([api.get("/v1/alerts").catch(() => ({ items: [] })), api.get("/v1/findings?status=open&limit=500").catch(() => ({ findings: [] }))])
      .then(([a, f]) => { if (on) setAttention({ alerts: (a.items || []).slice(0, 10).map((x) => ({ kind: x.kind, title: x.title })), openFindings: (f.findings || []).length }); });
    void load(); const t = setInterval(load, 60_000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const lastAssistant = [...(thread?.messages || [])].reverse().find((m) => m.role === "assistant");
  const lastTrail = lastAssistant ? store.runTrail?.[lastAssistant.id] : null;

  useCopilotReadable({ description: "What needs the user's attention now (live alerts, open findings count) and the steps Helm took in its last chat answer.", value: { ...attention, lastRunSteps: (lastTrail?.steps || []).map((s) => ({ summary: s.summary, status: s.status })) } });

  useCopilotReadable({
    description: "Current Helm workspace summary and active chat context. This is live app state.",
    value: {
      section: store.section,
      threadId: store.threadId,
      computeMode: store.computeMode,
      profile: store.workspace.profile,
      unreadMail: store.workspace.mail.filter((m) => m.unread).length,
      pendingActions: store.workspace.actions.filter((a) => a.status === "awaiting_review").length,
      todayEvents: store.workspace.events.slice(0, 5).map((e) => ({ title: e.title, start: e.start, end: e.end })),
      activeTask: store.agent.tasks.find((t) => ["running", "waiting_input", "waiting_approval"].includes(t.status))?.title,
      goals: store.agent.goals.map((g) => ({ title: g.title, status: g.status })),
      activeBrowserSessions: activeBrowsers.map((b: any) => ({ id: b.id, mode: b.mode, status: b.status, controlState: b.controlState, title: b.title, url: b.url })),
      recentMessages: (thread?.messages || []).slice(-6).map((m: any) => ({ role: m.role, text: String(m.text || "").slice(0, 300), cardTypes: (m.cards || []).map((c: any) => c.type) })),
    },
  });

  useCopilotAction({
    name: "navigate_workspace",
    description: "Navigate the Helm workspace to a section.",
    parameters: [
      { name: "section", type: "string", description: "One of: chat, activity, ideas, goals, apps, mail, calendar, browser, files", required: true },
    ],
    handler: async ({ section }) => {
      const allowed = ["chat", "activity", "ideas", "goals", "apps", "mail", "calendar", "browser", "files"];
      if (allowed.includes(section)) store.navigate(section as any);
      return { ok: allowed.includes(section), section };
    },
  });

  useCopilotAction({
    name: "ask_helm",
    description: "Send a prompt into the main Helm chat. Use this to run browser/desktop/generative UI actions through the same persisted chat+SSE backend path.",
    parameters: [{ name: "prompt", type: "string", description: "Prompt to send", required: true }],
    handler: async ({ prompt }) => {
      store.ask(prompt);
      return { ok: true, queuedIn: "main-chat" };
    },
  });

  useCopilotAction({
    name: "open_browser_session",
    description: "Open a browser/desktop session through the same Helm backend path. Respects selected compute mode unless mode is explicitly provided.",
    parameters: [
      { name: "url", type: "string", description: "URL to open", required: true },
      { name: "mode", type: "string", description: "browser or desktop", required: false },
    ],
    handler: async ({ url, mode }) => {
      const m = mode === "desktop" || mode === "browser" ? mode : store.computeMode;
      const prompt = mode ? `Open ${url} in ${m} mode` : `Open ${url}`;
      if (m !== store.computeMode) store.setComputeMode(m);
      store.ask(prompt);
      return { ok: true, mode: m, queuedIn: "main-chat" };
    },
  });

  useCopilotAction({
    name: "render_generative_ui",
    description: "Ask Helm to render an interactive generative UI card (chart/table/form/buttons/progress/choice) in the main chat using backend tools.",
    parameters: [
      { name: "prompt", type: "string", description: "What UI to render", required: true },
    ],
    handler: async ({ prompt }) => {
      store.ask(`Render this as interactive UI in chat: ${prompt}`);
      return { ok: true, queuedIn: "main-chat" };
    },
  });

  useCopilotAction({
    name: "list_checks",
    description: "List the data checks Helm can run on uploaded table files (CSV/JSON).",
    parameters: [],
    handler: async () => (await api.get("/v1/checks")).checks,
  });

  useCopilotAction({
    name: "run_check",
    description: "Run a data check on uploaded files and show the exceptions. fileIds: comma-separated file ids (1 or 2). params: JSON text, e.g. {\"columns\":[\"invoice_no\"]} for duplicates or {\"key\":\"invoice_no\",\"amount\":\"amount\"} for match.",
    parameters: [
      { name: "check", type: "string", required: true },
      { name: "fileIds", type: "string", required: true },
      { name: "params", type: "string", required: false },
      { name: "record", type: "boolean", description: "Save exceptions as findings for review", required: false },
    ],
    handler: async ({ check, fileIds, params, record }) => {
      let p = {}; try { p = params ? JSON.parse(params) : {}; } catch { return { ok: false, error: "params must be JSON" }; }
      const r = await api.post("/v1/checks/run", { check, fileIds: String(fileIds).split(",").map((x) => x.trim()).filter(Boolean), params: p, record: !!record });
      return { ok: true, summary: r.summary, exceptions: r.exceptions.slice(0, 30).map((e) => ({ severity: e.severity, title: e.title })), findingIds: r.findingIds };
    },
    render: ({ status, result }) => status !== "complete" ? <div style={{ fontSize: 12 }}>Running check…</div>
      : result?.ok ? <Rows title={`${result.summary.label}: ${result.summary.exceptions} exception(s)`} rows={result.exceptions.map((e) => `${e.severity} · ${e.title}`)} /> : <div style={{ fontSize: 12 }}>{result?.error || "Check failed"}</div>,
  });

  useCopilotAction({
    name: "list_findings",
    description: "List findings/exceptions (optionally by status: open, accepted, dismissed, query_sent, resolved).",
    parameters: [{ name: "status", type: "string", required: false }],
    handler: async ({ status }) => (await api.get(`/v1/findings${status ? `?status=${encodeURIComponent(status)}` : ""}`)).findings.slice(0, 50).map((f) => ({ id: f.id, severity: f.severity, title: f.title, status: f.status })),
    render: ({ status, result }) => status === "complete" && Array.isArray(result) ? <Rows title={`${result.length} finding(s)`} rows={result.map((f) => `${f.severity} · ${f.status} · ${f.title}`)} /> : null,
  });

  useCopilotAction({
    name: "update_finding",
    description: "Change a finding's status (accepted, dismissed, query_sent, resolved) with a note. Only when the user asks.",
    parameters: [{ name: "id", type: "string", required: true }, { name: "status", type: "string", required: true }, { name: "note", type: "string", required: false }],
    handler: async ({ id, status, note }) => { const r = await api.patch(`/v1/findings/${encodeURIComponent(id)}`, { status, note }); return { ok: true, id: r.finding.id, status: r.finding.status }; },
  });

  useCopilotAction({
    name: "build_document",
    description: "Build a report / working paper as a printable document in Files from findings. findingIds: comma-separated.",
    parameters: [{ name: "title", type: "string", required: true }, { name: "summary", type: "string", required: false }, { name: "findingIds", type: "string", required: false }],
    handler: async ({ title, summary, findingIds }) => {
      const r = await api.post("/v1/documents", { title, sections: summary ? [{ heading: "Summary", body: summary }] : [], findingIds: String(findingIds || "").split(",").map((x) => x.trim()).filter(Boolean) });
      return { ok: true, fileId: r.file.id, name: r.file.name, findings: r.findings, sources: r.sources };
    },
    render: ({ status, result }) => status === "complete" && result?.ok ? <Rows title={`Saved to Files: ${result.name}`} rows={[`${result.findings} finding(s), ${result.sources} source(s)`]} /> : null,
  });

  useCopilotAction({
    name: "get_alerts",
    description: "What needs attention now: approvals waiting, failed runs, open high-severity findings, AI limit.",
    parameters: [],
    handler: async () => (await api.get("/v1/alerts")).items.slice(0, 20).map((a) => ({ kind: a.kind, title: a.title })),
    render: ({ status, result }) => status === "complete" && Array.isArray(result) ? <Rows title={result.length ? `${result.length} alert(s)` : "Nothing needs attention"} rows={result.map((a) => `${a.kind} · ${a.title}`)} /> : null,
  });

  useCopilotAction({
    name: "explain_last_run",
    description: "Explain what Helm did in its last chat answer: each step, timing, sources used, approvals and tokens.",
    parameters: [],
    handler: async () => {
      if (!lastTrail?.runId) return { ok: false, note: "No recent run in this session." };
      const t = await api.get(`/v1/runs/${encodeURIComponent(lastTrail.runId)}/trace`);
      return { ok: true, steps: t.steps.map((s) => ({ summary: s.summary || s.tool, status: s.status, ms: s.ms })), sources: t.sources, approvals: t.approvals, tokens: t.usage.tokens };
    },
    render: ({ status, result }) => status === "complete" && result?.ok ? <Rows title={`${result.steps.length} step(s), ${result.tokens} tokens`} rows={result.steps.map((s) => `${s.status === "done" ? "✓" : s.status === "failed" ? "✕" : "…"} ${s.summary}${s.ms != null ? ` (${s.ms} ms)` : ""}`)} /> : null,
  });

  useCopilotAction({
    name: "create_workspace_goal",
    description: "Create a goal in the workspace. Only create when user explicitly asks.",
    parameters: [
      { name: "title", type: "string", required: true },
      { name: "description", type: "string", required: false },
      { name: "category", type: "string", required: false },
    ],
    handler: async ({ title, description, category }) => {
      store.createGoal({ title, description: description || "", category: category || "Personal", milestones: [] });
      return { ok: true, title };
    },
  });
}

