// @ts-nocheck
export type ApiError = { code: string; message: string; retryable: boolean; details?: unknown };

import { reportAppError } from "./AppErrors";

export class ApiClientError extends Error {
  name = "ApiClientError";
  status: number;
  code: string;
  retryable: boolean;
  details?: unknown;
  constructor(status: number, error: ApiError) {
    super(error.message);
    this.status = status;
    this.code = error.code;
    this.retryable = error.retryable;
    this.details = error.details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
      ...init,
    });
  } catch (e: any) {
    if (e?.name === "AbortError") throw e;
    const message = "No connection to the Helm server. Check your internet, or that the API is running.";
    reportAppError({ kind: "network", message });
    throw new ApiClientError(0, { code: "network_error", message, retryable: true });
  }
  const text = await res.text().catch(() => "");
  let data: any = null;
  if (text) {
    try { data = JSON.parse(text); }
    catch {
      if (res.status >= 502 && res.status <= 504) {
        const message = `The API server is not reachable (HTTP ${res.status}). It may be stopped or restarting.`;
        reportAppError({ kind: "server", message });
        throw new ApiClientError(res.status, { code: "backend_unavailable", message, retryable: true });
      }
      const snippet = text.slice(0, 140).replace(/\s+/g, " ").trim();
      throw new ApiClientError(res.status, {
        code: "invalid_json_response",
        message: `Server returned non-JSON response${snippet ? `: ${snippet}` : ""}`,
        retryable: res.status >= 500,
        details: { status: res.status, contentType: res.headers.get("content-type") },
      });
    }
  }
  if (!res.ok) {
    const err = data?.error || { code: "http_error", message: res.statusText || `Request failed (${res.status})`, retryable: res.status >= 500 };
    if (res.status >= 500) reportAppError({ kind: err.code === "backend_unavailable" ? "network" : "server", message: err.message || `Server error (${res.status})`, hint: err.hint });
    throw new ApiClientError(res.status, err);
  }
  reportAppError({ kind: "ok" });
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

export type MePayload = {
  user: { id: string; email: string; name: string; avatarUrl?: string | null };
  preferences: { theme: string; autoWorkflowRecording?: boolean; workspaceRole?: 'agent' | 'broker' };
  identity: { name: string; tone: "warm" | "concise" | "thoughtful"; avatar: "sky" | "sand" | "lilac"; showChatUpdates: boolean };
  summary: { unreadNotifications: number; awaitingApprovals: number; newIdeas: number; activeTask: null | { id: string; title: string; status: string }; threadCount: number };
};

export type ThreadDto = { id: string; name: string; archived: boolean; isMain: boolean; createdAt: string; updatedAt: string };
export type NotificationDto = { id: string; title: string; body: string; read: boolean; taskId?: string | null; actionId?: string | null; createdAt: string };
export type ThreadMessageDto = { id: string; threadId: string; role: "user" | "assistant" | "system"; text: string; cards: any[]; toolTrace: any[]; runId?: string | null; createdAt: string; updatedAt: string };
export type ChatRunDto = { id: string; status: string; threadId: string; assistantMessageId?: string | null };
export type ChatRunResponse = { run: ChatRunDto; message?: { id: string; role: string; text: string } };
export type FileDto = { id: string; name: string; mimeType?: string | null; size?: number | null; url?: string | null; source?: string; status?: string; createdAt?: string; updatedAt?: string; pageCount?: number; fields?: any[]; parentId?: string; folder?: string; metadata?: Record<string, unknown> };
export type UploadFileDto = FileDto & { note?: string };
export type ActionDto = { id: string; title: string; kind: "email.send" | "calendar.create" | "calendar.update" | "calendar.delete"; data: Record<string, unknown>; status: string; hash: string; createdAt: string; expiresAt: string; result?: string; error?: string; account?: string };
export type ActionAuditDto = { id: string; actionId: string; event: string; idempotencyKey?: string; requestHash?: string; detail?: Record<string, unknown>; createdAt: string };
export type TaskDto = { id: string; title: string; prompt: string; kind: string; status: string; goalId?: string; milestoneId?: string; plan: any[]; evidence: any[]; input: Record<string, unknown>; state: Record<string, unknown>; createdAt: string; updatedAt: string; nextRunAt?: string; actionId?: string | null; result?: string; error?: string | null; question?: string; suggestions?: string[]; artifactIds?: string[] };
export type TaskEventDto = { id: string; taskId: string; date: string; kind: string; title: string; detail: string; metadata?: Record<string, unknown> };
export type IdeaDto = { id: string; title: string; reason?: string; prompt?: string; kind?: string; input?: Record<string, unknown>; evidence?: any[]; status: 'new' | 'accepted' | 'dismissed' | string; taskId?: string; dismissedReason?: string; sourceKey?: string; createdAt: string; updatedAt: string };

export type GoalDto = { id: string; title: string; description?: string; category?: string; status: 'active' | 'paused' | 'completed' | string; createdAt: string; updatedAt: string; milestones: { id: string; title: string; done: boolean; completedAt?: string }[] };

export type PlaybookStepDto = { id: string; kind: 'desktop'|'browser'|'api'|'script'|'file'|'condition'|'approval'|'email_send'; title: string; inputs?: Record<string, unknown>; dependsOn?: string[]; successCriteria?: string; errorPolicy?: 'fail'|'continue'|'retry'; requiresApproval?: boolean; evidence?: Record<string, unknown>[] };
export type PlaybookProvenanceDto = { origin?: string; sourceRecordingId?: string|null; sourceWorkflowRunId?: string|null; sourceAgentRunId?: string|null; sourceChatThreadId?: string|null; sourceMessageId?: string|null; sourcePlaybookId?: string|null; sourceVersion?: number|null; createdBy?: string|null };
export type PlaybookVersionDto = { id: string; playbookId: string; version: number; name: string; description?: string; status: string; steps: PlaybookStepDto[]; createdAt: string; provenance?: PlaybookProvenanceDto; metadata?: Record<string, unknown> };
export type PlaybookDto = { id: string; name: string; description?: string; status: string; latestVersion: number; createdAt: string; updatedAt: string; latest?: PlaybookVersionDto | null; provenance?: PlaybookProvenanceDto; metadata?: Record<string, unknown> };
export type WorkflowStepRunDto = { id:string; runId:string; stepId:string; stepIndex:number; kind:string; title:string; status:string; attempt:number; input?:any; tool?:string|null; action?:string|null; output?:any; error?:string|null; idempotencyKey?:string|null; actionId?:string|null; evidence?:any[]; metadata?:Record<string,unknown>; startedAt?:string|null; finishedAt?:string|null; createdAt:string; updatedAt:string };
export type WorkflowRunDto = { id: string; playbookId: string; playbookVersion: number; status: string; trigger?: string; input?: Record<string, unknown>; stepStates?: { id:string; kind:string; title:string; status:string; attempt:number; input?:any; tool?:string|null; action?:string|null; idempotencyKey?:string|null; error?:string; output?:any; actionId?:string; startedAt?:string; finishedAt?:string; evidence?:any[] }[]; stepRuns?: WorkflowStepRunDto[]; currentStepId?: string | null; result?: any; error?: string | null; createdAt: string; updatedAt: string; startedAt?: string | null; finishedAt?: string | null; provenance?: PlaybookProvenanceDto; playbookName?: string; source?: string; linkedAgentRunId?: string | null };
export type PlaybookGraphDto = { playbookId: string; version: number | null; name?: string; status?: string; backendOnly?: boolean; nodes: {id:string;kind:string;title:string;visual:boolean;order:number;status:string}[]; edges: {id:string;from:string;to:string;kind:string}[] };
export type ActivityDto = { id: string; title: string; detail: string; date: string; status: string; actionId?: string; taskId?: string; metadata?: Record<string, unknown> };
export type BrowserSessionDto = { id: string; userId?: string; threadId?: string | null; mode: 'browser' | 'desktop'; provider: string; status: string; controlState: 'agent' | 'human' | 'paused'; title: string; url: string; screenshot?: { artifactId?: string; url?: string; capturedAt?: string } | null; lastError?: { code: string; message: string; retryable: boolean } | null; metadata?: Record<string, unknown>; createdAt: string; updatedAt: string; closedAt?: string | null };

export type DesktopActionDto = {
  type: 'open_url' | 'click' | 'type' | 'key' | 'scroll' | 'wait' | 'screenshot' | 'move' | 'drag' | 'wait_for' | 'observe' | 'launch' | 'bash' | 'clipboard_get' | 'clipboard_set' | 'window_focus' | 'windows' | 'agent_desktop';
  [k: string]: unknown;
};
export type DesktopWorkflowDto = { id?: string; name?: string; status?: string; video?: boolean; [k: string]: unknown };

export type ConnectionDto = {
  id: string;
  provider: string;
  displayName: string;
  status: string;
  externalAccountId?: string | null;
  accountLabel?: string | null;
  scopes?: string[];
  capabilities?: string[];
  health?: Record<string, unknown>;
  lastSyncAt?: string | null;
  lastError?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};
export type ConnectionCatalogItemDto = {
  provider: string;
  name: string;
  kind: 'connector' | 'local';
  auth: 'composio' | 'none';
  capabilities: string[];
  description: string;
  connection: ConnectionDto | null;
  connected: boolean;
  configured: boolean;
};

export type MailDto = { id: string; threadId: string; from: string; sender: string; to: string[]; subject: string; body: string; snippet?: string; date: string; unread: boolean; label: string; attachments: any[]; provider?: string; providerMessageId?: string | null };
export type CalendarEventDto = { id: string; calendarId: string; title: string; start: string; end: string; allDay: boolean; timeZone: string; location: string; description: string; attendees: string[]; provider?: string; providerEventId?: string | null };

export async function streamChatRun(
  body: { threadId: string; prompt: string; computeMode?: "browser" | "desktop" },
  handlers: {
    onStarted?: (data: any) => void;
    onDelta?: (data: any) => void;
    onCard?: (data: any) => void;
    onCompleted?: (data: any) => void;
    onRunCompleted?: (data: any) => void;
    onError?: (data: any) => void;
    onToolStarted?: (data: any) => void;
    onToolCompleted?: (data: any) => void;
    onSources?: (data: any) => void;
  },
  signal?: AbortSignal,
): Promise<ChatRunResponse | void> {
  const res = await fetch("/v1/chat/runs", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
  });
  const ct = res.headers.get("content-type") || "";
  if (!res.ok) {
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    const err = data?.error || { code: "http_error", message: res.statusText, retryable: res.status >= 500 };
    throw new ApiClientError(res.status, err);
  }
  if (ct.includes("application/json")) {
    return (await res.json()) as ChatRunResponse;
  }
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, idx).replace(/\r\n/g, "\n");
      buffer = buffer.slice(idx + 2);
      let event = "message";
      const dataLines: string[] = [];
      for (const line of chunk.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      let data: any = null;
      try { data = JSON.parse(dataLines.join("\n")); } catch { data = dataLines.join("\n"); }
      if (event === "run.started") handlers.onStarted?.(data);
      else if (event === "message.delta") handlers.onDelta?.(data);
      else if (event === "message.card") handlers.onCard?.(data);
      else if (event === "message.completed") handlers.onCompleted?.(data);
      else if (event === "run.completed") handlers.onRunCompleted?.(data);
      else if (event === "error") handlers.onError?.(data);
      else if (event === "tool.started") handlers.onToolStarted?.(data);
      else if (event === "tool.completed") handlers.onToolCompleted?.(data);
      else if (event === "run.sources") handlers.onSources?.(data);
    }
  }
}




export type WorkflowRecordingDto = {
  id: string;
  sessionId?: string | null;
  sessionMode: 'desktop' | 'browser';
  status: string;
  name: string;
  source?: Record<string, unknown>;
  events?: Record<string, unknown>[];
  evidence?: Record<string, unknown>[];
  draftPlaybookId?: string | null;
  draftVersion?: number | null;
  error?: string | null;
  startedAt: string;
  stoppedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgentRunDto = { id:string; userId?:string; threadId?:string|null; objective:string; status:string; mode?:string; source?:string; currentCycle:number; maxCycles:number; maxToolCalls:number; maxDurationMs:number; toolCalls:number; lastError?:string|null; result?:any; metadata?:Record<string,unknown>; startedAt?:string|null; finishedAt?:string|null; createdAt:string; updatedAt:string; linkedWorkflowRunId?: string | null };
export type AgentRunCycleDto = { id:string; runId:string; cycleNo:number; status:string; selectedTool?:string|null; toolInput?:any; toolRunId?:string|null; observation?:any; error?:string|null; idempotencyKey?:string|null; startedAt:string; finishedAt?:string|null; createdAt:string; updatedAt:string };
export type AgentRunEventDto = { id:string; runId:string; seq:number; cycleNo?:number|null; event:string; data?:Record<string,unknown>; createdAt:string };


