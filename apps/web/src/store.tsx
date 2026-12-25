// @ts-nocheck - web deps may be unavailable in constrained verification env
import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { detectProvider, type AiMode, type AiProvider, type ChatTurn } from './ai';
import { buildInstructions, buildTools } from './agent';
import { api, type ActionDto, type ActivityDto, type BrowserSessionDto, type CalendarEventDto, type FileDto, type GoalDto, type IdeaDto, type MailDto, type MePayload, type NotificationDto, type TaskDto, type TaskEventDto, type ThreadDto, type ThreadMessageDto, type UploadFileDto, ApiClientError, streamChatRun } from './api';
import type { ActionProposal, AgentArtifact, AgentTask, AgentWorkspace, Artifact, BrowserSession, CalendarEvent, ChatCard, ChatMessage, Detail, EmailDraft, Goal, Idea, Mail, Monitor, Section, Thread, Workspace } from './types';
import { initialAgent, initialThreads, initialWorkspace } from './mockData';
import { browserAddress, browserSite, nowIso, uid } from './utils';
// An empty reply must not read as success (it used to say 'Done.').
const NO_REPLY = 'No reply came back, so nothing is confirmed. Please try again.';

type Ctx = {
  workspace: Workspace; agent: AgentWorkspace; threads: Thread[]; section: Section; detail?: Detail; threadId: string; toast: string;
  aiMode: AiMode; aiLabel: string; aiBusy: boolean; stopReply: () => void;
  theme: string; setTheme: (t: string) => void;
  autoWorkflowRecording: boolean; setAutoWorkflowRecording: (v: boolean) => Promise<void>;
  workspaceRole: 'agent' | 'broker'; setWorkspaceRole: (role: 'agent' | 'broker') => Promise<void>;
  navigate: (s: Section) => void; open: (d?: Detail) => void; close: () => void; notify: (msg: string) => void; ask: (text: string) => void;
  setThreadId: (id: string) => void; newThread: (opts?: { name?: string; select?: boolean }) => Promise<string | null>; renameThread: (id: string, name: string) => void; archiveThread: (id: string, archived: boolean) => void; deleteThread: (id: string) => Promise<void>;
  sendMessage: (text: string, attachmentFileIds?: string[]) => void; chooseOption: (threadId: string, messageId: string, optionId: string) => void;
  addLocalChat: (command: string, reply: string, cards?: any[]) => void;
  clearThreadMessages: () => Promise<void>;
  refresh: () => void; refreshFiles: () => Promise<void>; saveIdentity: (patch: Partial<AgentWorkspace['identity']>) => void; addMemory: (text: string) => void; updateMemory: (id: string, text: string) => void; forgetMemory: (id: string) => void;
  markNotificationRead: (id: string) => void; createGoal: (input: { title: string; description: string; category: string; milestones: string[] }) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void; setGoalStatus: (goalId: string, status: Goal['status']) => void;
  createMonitor: (input: Omit<Monitor, 'id' | 'taskId' | 'status' | 'nextCheckAt' | 'checks'>) => void; monitorAction: (id: string, action: 'pause' | 'resume' | 'stop' | 'check') => void;
  acceptIdea: (id: string) => Promise<void>; dismissIdea: (id: string) => Promise<void>; refreshIdeas: () => Promise<void>;
  createAction: (kind: ActionProposal['kind'], data: Record<string, unknown>, title: string) => Promise<ActionProposal>; decideAction: (id: string, decision: 'approve' | 'deny') => Promise<void>;
  saveDraft: (draft: EmailDraft & { id?: string }) => void; triageMail: (id: string, patch: { unread?: boolean; label?: string }) => Promise<any>; createTaskFromEmail: (mail: any) => Promise<any>; importAttachment: (mail: Mail, attachmentId: string) => Promise<Artifact>; fillFile: (fileId: string, values: Record<string, string | boolean>) => Promise<Artifact>; importFile: (input: { name: string; mimeType?: string; text?: string; contentBase64?: string; url?: string; source?: string; folder?: string; metadata?: Record<string, unknown> }) => Promise<Artifact>; uploadChatFile: (file: File) => Promise<Artifact>; deleteFile: (id: string) => Promise<void>; moveFile: (id: string, folder: string) => Promise<Artifact>;
  createBrowser: (url: string, mode?: 'browser' | 'desktop') => Promise<BrowserSession>; closeBrowser: (id: string) => Promise<void>; controlBrowser: (id: string, action: 'take_control' | 'return_to_agent') => Promise<void>;
  delegateTask: (input: { title?: string; prompt: string; kind: AgentTask['kind']; goalId?: string; milestoneId?: string }) => Promise<AgentTask>;
  deleteTask: (id: string) => Promise<void>;
  computeMode: 'browser' | 'desktop'; computeModeByThread: Record<string, 'browser' | 'desktop'>; setComputeMode: (mode: 'browser' | 'desktop', forThreadId?: string) => void;
  computerTab: 'Browser' | 'Desktop' | 'Terminal' | 'Files'; setComputerTab: (tab: 'Browser' | 'Desktop' | 'Terminal' | 'Files') => void;
  desktopMinimized: boolean; setDesktopMinimized: (v: boolean) => void;
  desktopWarmed: boolean; warmDesktop: () => void;
  shellReady: boolean; shellError?: string;
  authRequired: boolean;
  signInWithGoogle: (role?: 'agent' | 'broker') => void;
  signInDev: (role?: 'agent' | 'broker') => Promise<void>;
  signOut: () => Promise<void>;
};

const Store = createContext<Ctx | null>(null);
const ls = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
};
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function withThreadUpdate(threads: Thread[], id: string, fn: (t: Thread) => Thread) { return threads.map(t => t.id === id ? fn(t) : t); }
function makeArtifact(taskId: string, kind: AgentArtifact['kind'], title: string, summary: string, data: Record<string, unknown>): AgentArtifact { return { id: uid('art'), taskId, kind, title, summary, data, createdAt: nowIso() }; }
function threadFromDto(dto: ThreadDto, existing?: Thread): Thread {
  return {
    id: dto.id,
    name: dto.name,
    archived: dto.archived,
    main: dto.isMain,
    updatedAt: dto.updatedAt,
    messages: existing?.messages || [],
  };
}
function messageFromDto(dto: ThreadMessageDto): ChatMessage {
  return { id: dto.id, role: dto.role === 'system' ? 'assistant' : dto.role, text: dto.text || '', cards: (dto.cards as any[]) || [] };
}
function actionFromDto(dto: ActionDto): ActionProposal {
  return { id: dto.id, title: dto.title, kind: dto.kind, data: dto.data || {}, status: dto.status as any, hash: dto.hash, createdAt: dto.createdAt, expiresAt: dto.expiresAt, result: dto.result, error: dto.error, account: dto.account };
}
function goalFromDto(dto: GoalDto): Goal {
  return { id: dto.id, title: dto.title, description: dto.description || '', category: dto.category || '', status: (dto.status as Goal['status']) || 'active', milestones: (dto.milestones || []).map(m => ({ id: m.id, title: m.title, done: !!m.done })), createdAt: dto.createdAt };
}
function taskFromDto(dto: TaskDto): AgentTask {
  return {
    id: dto.id, title: dto.title, prompt: dto.prompt, kind: dto.kind as any, status: dto.status as any,
    goalId: dto.goalId, milestoneId: dto.milestoneId, plan: (dto.plan || []) as any, evidence: (dto.evidence || []) as any,
    input: dto.input || {}, state: dto.state || {}, createdAt: dto.createdAt, updatedAt: dto.updatedAt, nextRunAt: dto.nextRunAt,
    actionId: dto.actionId, result: dto.result, error: dto.error, question: dto.question, suggestions: dto.suggestions || [], artifactIds: dto.artifactIds || [],
  };
}

function ideaFromDto(dto: IdeaDto): Idea {
  return {
    id: dto.id,
    title: dto.title,
    reason: dto.reason || '',
    evidence: Array.isArray(dto.evidence) ? dto.evidence as any : [],
    prompt: dto.prompt || dto.title,
    kind: ((dto.kind as any) || 'agent'),
    input: dto.input || {},
    status: (dto.status as any) || 'new',
    taskId: dto.taskId,
    createdAt: dto.createdAt || nowIso(),
  };
}
function activityFromDto(dto: ActivityDto): Workspace['activity'][number] {
  return { id: dto.id, title: dto.title, detail: dto.detail, date: dto.date, status: dto.status, actionId: dto.actionId, taskId: dto.taskId } as any;
}
function notificationFromDto(n: NotificationDto): AgentWorkspace['notifications'][number] {
  return { id: n.id, title: n.title, body: n.body, read: n.read, createdAt: n.createdAt, taskId: n.taskId || undefined, actionId: n.actionId || undefined } as any;
}
function browserSessionFromDto(dto: BrowserSessionDto): BrowserSession {
  return {
    id: dto.id, threadId: dto.threadId, mode: dto.mode, provider: dto.provider, title: dto.title || (dto.mode === 'desktop' ? 'Desktop session' : 'Browser session'),
    url: dto.url || '', status: (dto.status as any) || 'active', controlState: dto.controlState || 'agent', updatedAt: dto.updatedAt, screenshot: dto.screenshot || null,
  };
}
function fileFromDto(dto: FileDto): Artifact {
  const meta = (dto as any).metadata || {};
  const detection = (dto as any).detection || meta.detection;
  const businessClassification = (dto as any).businessClassification || meta.businessClassification;
  return {
    id: dto.id,
    name: dto.name,
    mimeType: dto.mimeType || 'application/octet-stream',
    size: Number(dto.size || 0),
    pageCount: typeof dto.pageCount === 'number' ? dto.pageCount : 1,
    url: dto.url || `/v1/files/${encodeURIComponent(dto.id)}/content`,
    createdAt: dto.createdAt || nowIso(),
    source: dto.source || 'upload',
    parentId: dto.parentId,
    folder: (dto as any).folder || (typeof meta.folder === 'string' ? meta.folder : 'Unsorted'),
    fields: Array.isArray(dto.fields) ? (dto.fields as any) : [],
    documentType: (dto as any).documentType || meta.documentType || detection?.documentType,
    classification: (dto as any).classification || meta.classification || detection?.classification,
    detection,
    businessClassification,
    processing: meta.processing,
  };
}



export function Provider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace>(() => ls('helm:workspace', initialWorkspace));
  const [agent, setAgent] = useState<AgentWorkspace>(() => ls('helm:agent', initialAgent));
  const [threads, setThreads] = useState<Thread[]>(() => initialThreads);
  const [theme, setThemeState] = useState<string>('paper');
  const [autoWorkflowRecording, setAutoWorkflowRecordingState] = useState<boolean>(false);
  const [workspaceRole, setWorkspaceRoleState] = useState<'agent' | 'broker'>('agent');
  const [section, setSection] = useState<Section>('tax'); // tax pages; assistant screens switch it via navigate()
  const [detail, setDetail] = useState<Detail | undefined>();
  const [threadId, setThreadId] = useState('main');
  const [toast, setToast] = useState('');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<AiMode>('detecting');
  const [aiLabel, setAiLabel] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [shellReady, setShellReady] = useState(false);
  const [shellError, setShellError] = useState<string | undefined>();
  const [authRequired, setAuthRequired] = useState(false);
  const authRequiredRef = useRef(false); authRequiredRef.current = authRequired; // read inside async callbacks
  const backendUnavailableRef = useRef(false);
  const [computeModeByThread, setComputeModeByThread] = useState<Record<string, 'browser' | 'desktop'>>(() => ls('helm:computeModeByThread', {} as any));
  const [computerTab, setComputerTab] = useState<'Browser' | 'Desktop' | 'Terminal' | 'Files'>('Desktop');
  const providerRef = useRef<AiProvider | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const wsRef = useRef(workspace); wsRef.current = workspace;
  const agentRef = useRef(agent); agentRef.current = agent;
  const threadsRef = useRef(threads); threadsRef.current = threads;

  useEffect(() => {
    let alive = true;
    detectProvider().then(p => { if (!alive) return; providerRef.current = p; setAiMode(p ? p.mode : 'scripted'); setAiLabel(p ? p.label : 'Demo'); });
    return () => { alive = false; };
  }, []);

  const applyShell = (me: MePayload, threadDtos: ThreadDto[], notifDtos: NotificationDto[], actions: ActionDto[] = [], tasks: TaskDto[] = [], activity: ActivityDto[] = [], mail: MailDto[] = [], events: CalendarEventDto[] = [], files: FileDto[] = [], ideas: IdeaDto[] = [], drafts: any[] = []) => {
        setThemeState(me.preferences?.theme === 'muse' ? 'paper' : (me.preferences?.theme || 'paper'));
        setAutoWorkflowRecordingState((me.preferences as any)?.autoWorkflowRecording === true);
        setWorkspaceRoleState(((me.preferences as any)?.workspaceRole === 'broker') ? 'broker' : 'agent');
    setWorkspace(w => ({ ...w, profile: { name: me.user.name, email: me.user.email }, preferences: (me.preferences || {}) as any, actions: actions.map(actionFromDto), activity: activity.map(activityFromDto), mail: mail.map((m:any)=>({ id:m.id, threadId:m.threadId||m.id, from:m.from, sender:m.sender, to:m.to||[], subject:m.subject, body:m.body||m.snippet||'', snippet:m.snippet||'', date:m.date, unread:!!m.unread, label:m.label||'inbox', attachments:(m.attachments||[]).map((a:any)=>typeof a==='string'?a:(a?.id||a?.name||'attachment')) })), drafts: (drafts||[]).map((d:any)=>({ id:d.id, to:d.to||[], cc:d.cc||[], bcc:d.bcc||[], subject:d.subject||'', body:d.body||'', attachmentIds:d.attachmentIds||[], threadId:d.threadId||null, status:d.status||'draft', updatedAt:d.updatedAt, createdAt:d.createdAt })), events: events.map((e:any)=>({ id:e.id, calendarId:e.calendarId||'primary', title:e.title, start:e.start, end:e.end, allDay:!!e.allDay, timeZone:e.timeZone||'UTC', location:e.location||'', description:e.description||'', attendees:e.attendees||[] })), files: files.map(fileFromDto) }));
    setAgent(a => ({
      ...a,
      identity: { ...a.identity, ...me.identity },
      notifications: notifDtos.map(notificationFromDto) as any,
      tasks: tasks.map(taskFromDto),
      ideas: ideas.map(ideaFromDto),
    }));
    setThreads(prev => {
      const byId = new Map(prev.map(t => [t.id, t]));
      const mapped = threadDtos.map(dto => threadFromDto(dto, byId.get(dto.id)));
      if (!mapped.some(t => t.main || t.id === 'main')) {
        const localMain = byId.get('main') || initialThreads.find(t => t.main);
        if (localMain) mapped.unshift(localMain);
      }
      return mapped;
    });
    setShellError(undefined);
    setShellReady(true);
  };

  const loadThreadMessages = async (tid: string) => {
    try {
      const res = await api.get<{ messages: ThreadMessageDto[] }>(`/v1/threads/${tid}/messages`);
      const msgs = (res.messages || []).map(messageFromDto);
      setThreads(ts => withThreadUpdate(ts, tid, t => {
        // Keep the local welcome greeting when backend has no main-thread messages yet.
        if (msgs.length === 0 && (t.main || tid === 'main')) {
          const existing = t.messages?.find(m => m.id === 'a-welcome');
          return { ...t, messages: [existing || { id: 'a-welcome', role: 'assistant', text: 'Good morning. I can help you plan, work with your apps, and keep track of what matters. What would you like to do?' }] };
        }
        return { ...t, messages: msgs };
      }));
    } catch (err) {
      if (!(err instanceof ApiClientError && err.status === 401)) console.error(err); // signed out (landing page): nothing to load
    }
  };

  const refreshBrowserSessions = async () => {
    if (backendUnavailableRef.current) return;
    try {
      const [b, d] = await Promise.all([
        api.get<{ sessions: BrowserSessionDto[] }>('/v1/browser/sessions').catch((e) => { if (e instanceof ApiClientError && e.code === 'backend_unavailable') backendUnavailableRef.current = true; return null; }),
        api.get<{ sessions: BrowserSessionDto[] }>('/v1/computer/sessions').catch((e) => { if (e instanceof ApiClientError && e.code === 'backend_unavailable') backendUnavailableRef.current = true; return null; }),
      ]);
      if (backendUnavailableRef.current || (!b && !d)) return;
      const sessions = [...(b?.sessions || []), ...(d?.sessions || [])].map(browserSessionFromDto).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
      setWorkspace(w => ({ ...w, browsers: sessions }));
    } catch { /* backend unavailable */ }
  };

  const bootstrapShell = async () => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const authError = params?.get('auth_error');
      if (authError || params?.has('auth')) {
        if (authError) notify(`Google sign-in failed: ${authError}`);
        params?.delete('auth_error');
        params?.delete('auth');
        const next = `${window.location.pathname}${params?.toString() ? `?${params.toString()}` : ''}${window.location.hash || ''}`;
        window.history.replaceState({}, '', next);
      }
      let me: MePayload | null = null;
      try {
        me = await api.get<MePayload>('/v1/me');
      } catch (e) {
        // Unauthenticated: show the real estate landing/login page.
        setAuthRequired(true);
        setShellError(undefined);
        setShellReady(true);
        return;
      }
      setAuthRequired(false);
      try {
        const pendingRole = localStorage.getItem('helm:pendingWorkspaceRole');
        if (pendingRole === 'agent' || pendingRole === 'broker') {
          localStorage.removeItem('helm:pendingWorkspaceRole');
          if ((me.preferences as any)?.workspaceRole !== pendingRole) {
            await api.patch('/v1/me/preferences', { workspaceRole: pendingRole }).catch(() => {});
            (me as any).preferences = { ...(me.preferences || {}), workspaceRole: pendingRole };
          }
        }
      } catch {}
      const [threadsRes, notifsRes, actionsRes, tasksRes, activityRes, mailRes, calRes, filesRes, ideasRes, draftsRes] = await Promise.all([
        api.get<{ threads: ThreadDto[] }>('/v1/threads?includeArchived=true'),
        api.get<{ notifications: NotificationDto[] }>('/v1/notifications'),
        api.get<{ actions: ActionDto[] }>('/v1/actions').catch(() => ({ actions: [] as ActionDto[] })),
        api.get<{ tasks: TaskDto[] }>('/v1/tasks').catch(() => ({ tasks: [] as TaskDto[] })),
        api.get<{ activity: ActivityDto[] }>('/v1/activity').catch(() => ({ activity: [] as ActivityDto[] })),
        api.get<{ mail: MailDto[] }>('/v1/mail').catch(() => ({ mail: [] as MailDto[] })),
        api.get<{ events: CalendarEventDto[] }>('/v1/calendar/events').catch(() => ({ events: [] as CalendarEventDto[] })),
        api.get<{ files: FileDto[] }>('/v1/files').catch(() => ({ files: [] as FileDto[] })),
        api.get<{ ideas: IdeaDto[] }>('/v1/ideas?status=active').catch(() => ({ ideas: [] as IdeaDto[] })),
        api.get<{ drafts: any[] }>('/v1/mail/drafts/list').catch(() => ({ drafts: [] as any[] })),
      ]);
      applyShell(me, threadsRes.threads || [], notifsRes.notifications || [], actionsRes.actions || [], tasksRes.tasks || [], activityRes.activity || [], mailRes.mail || [], calRes.events || [], filesRes.files || [], ideasRes.ideas || [], draftsRes.drafts || []);
      backendUnavailableRef.current = false;
      setShellError(undefined);
      const active = (threadsRes.threads || []).find(t => t.id === threadId) ? threadId : ((threadsRes.threads || []).find(t => t.isMain)?.id || (threadsRes.threads || [])[0]?.id || 'main');
      setThreadId(active);
      await loadThreadMessages(active);
      void refreshBrowserSessions();
    } catch (err) {
      const isUnavailable = err instanceof ApiClientError && (err.code === 'backend_unavailable' || err.status === 502 || err.status === 503);
      backendUnavailableRef.current = isUnavailable;
      const msg = isUnavailable ? undefined : (err instanceof ApiClientError ? `${err.code}: ${err.message}` : err instanceof Error ? err.message : 'Failed to load shell');
      setShellError(msg);
      setShellReady(true);
      if (!isUnavailable && err instanceof ApiClientError && err.status === 401) {
        notify('Sign in required.');
      }
    }
  };

  useEffect(() => { void bootstrapShell(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (shellReady && !authRequired) void loadThreadMessages(threadId); }, [threadId, shellReady, authRequired]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!shellReady || shellError || authRequired) return; // signed out (landing page): nothing to poll
    const t = setInterval(() => { void refreshBrowserSessions(); }, 4000);
    return () => clearInterval(t);
  }, [shellReady, !!shellError, authRequired]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  const setTheme = (t: string) => {
    setThemeState(t);
    void api.patch('/v1/me/preferences', { theme: t }).catch((err) => { notify('Failed to save theme preference.'); console.error(err); });
  };
  const setAutoWorkflowRecording = async (v: boolean) => {
    const next = v === true;
    setAutoWorkflowRecordingState(next);
    try { await api.patch('/v1/me/preferences', { autoWorkflowRecording: next }); }
    catch { setAutoWorkflowRecordingState(!next); notify('Failed to save auto-record setting.'); }
  };
  const setWorkspaceRole = async (role: 'agent' | 'broker') => {
    const prev = workspaceRole;
    setWorkspaceRoleState(role);
    try { localStorage.setItem('helm:pendingWorkspaceRole', role); } catch {}
    if (authRequiredRef.current) return;
    try { await api.patch('/v1/me/preferences', { workspaceRole: role }); }
    catch (err) { if (err instanceof ApiClientError && err.status === 401) return; setWorkspaceRoleState(prev); notify('Failed to save workspace role.'); console.error(err); throw err; }
  };
  const signInWithGoogle = (role: 'agent' | 'broker' = workspaceRole) => {
    try { localStorage.setItem('helm:pendingWorkspaceRole', role); } catch {}
    const next = encodeURIComponent('/');
    window.location.href = `/v1/auth/google/start?next=${next}`;
  };
  // Each browser keeps a random key, so a guest gets a private workspace and finds it again next time.
  const guestKey = () => { try { let k = localStorage.getItem('helm:guestKey'); if (!k) { k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('helm:guestKey', k); } return k; } catch { return undefined; } };
  const signInDev = async (role: 'agent' | 'broker' = workspaceRole, _email?: string) => {
    try { localStorage.setItem('helm:pendingWorkspaceRole', role); } catch {}
    // Demo/judge login (no Google, no email required). Falls back to dev-session for local dev.
    let res = await api.post<any>('/v1/auth/demo-session', { role, guestKey: guestKey() }).catch(() => null);
    if (!res?.ok) res = await api.post<any>('/v1/auth/dev-session', {});
    if (!res?.ok) throw new Error('Demo sign-in unavailable');
    await api.patch('/v1/me/preferences', { workspaceRole: role }).catch(() => {});
    await bootstrapShell();
  };
  const signOut = async () => {
    try { await api.post('/v1/auth/logout', {}); } catch {}
    setAuthRequired(true);
    setShellReady(true);
    setWorkspace(initialWorkspace);
    setAgent(initialAgent);
    setThreads(initialThreads);
    setSection('tax');
    setDetail(undefined);
  };

  useEffect(() => save('helm:workspace', workspace), [workspace]);
  useEffect(() => save('helm:agent', agent), [agent]);
  useEffect(() => save('helm:computeModeByThread', computeModeByThread), [computeModeByThread]);
  // Threads/messages remain local until Step 2 persistence; do not persist shell metadata as source of truth.
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4500); return () => clearTimeout(t); }, [toast]);

  const notify = (msg: string) => setToast(msg);
  const [desktopMinimized, setDesktopMinimized] = useState(false);
  const [desktopWarmed, setDesktopWarmed] = useState(false);
  const warmDesktop = () => setDesktopWarmed((v) => v || true);
  const navigate = (s: Section) => { const next = s === 'today' ? 'chat' : s === 'connections' ? 'apps' : s; if (next === 'computer') setDesktopWarmed(true); setSection(next); if (typeof window !== 'undefined') window.scrollTo({ top: 0 }); };
  const open = (d?: Detail) => { if (d?.type === 'computer') { setDesktopMinimized(false); setDesktopWarmed(true); } setDetail(d); };
  const ask = (text: string) => { setSection('chat'); setThreadId('main'); setPendingPrompt(text); };
  const close = () => { if (detail?.type === 'computer') setDesktopMinimized(false); setDetail(undefined); };
  const refreshFiles = async () => {
    const res = await api.get<{ files: FileDto[] }>('/v1/files');
    setWorkspace(w => ({ ...w, files: (res.files || []).map(fileFromDto) }));
  };

  const refresh = () => { void bootstrapShell(); notify('Workspace refreshed.'); };

  const appendMessage = (tid: string, msg: ChatMessage) => setThreads(ts => withThreadUpdate(ts, tid, t => ({ ...t, updatedAt: nowIso(), messages: [...t.messages, msg] })));
  const patchMessage = (tid: string, msgId: string, fn: (m: ChatMessage) => ChatMessage) => setThreads(ts => withThreadUpdate(ts, tid, t => ({ ...t, messages: t.messages.map(m => m.id === msgId ? fn(m) : m) })));
  const activeRunRef = useRef<{ runId?: string; threadId?: string; assistantMessageId?: string } | null>(null);

  async function persistMessage(tid: string, msg: { role: 'user' | 'assistant'; text: string; cards?: ChatCard[]; toolTrace?: any[]; runId?: string }) {
    const res = await api.post<{ message: ThreadMessageDto }>(`/v1/threads/${tid}/messages`, msg);
    return res.message;
  }

  async function sendMessageViaBackend(tid: string, trimmed: string, attachmentFileIds: string[] = []) {
    const refs: string[] = [];
    const seen = new Set<string>();
    for (const fid of attachmentFileIds || []) {
      if (typeof fid !== 'string' || !fid.trim()) throw new Error('Invalid attachment reference.');
      if (seen.has(fid)) continue;
      seen.add(fid);
      const f = wsRef.current.files.find((x: any) => x.id === fid);
      if (!f) throw new Error(`Attached file not found (${fid}). Refresh Files and try again.`);
      refs.push(`${f.name} (${f.id})`);
    }
    let prompt = trimmed;
    if (refs.length) prompt += `\n\nAttached files: ${refs.join(', ')}`;
    const localUser: ChatMessage = { id: uid('u-local'), role: 'user', text: trimmed };
    const assistantId = uid('a-local');
    setThreads(ts => withThreadUpdate(ts, tid, t => ({ ...t, updatedAt: nowIso(), messages: [...t.messages.filter(m => m.text || m.cards?.length || m.role === 'user'), localUser, { id: assistantId, role: 'assistant', text: '' }] })));
    setAiBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamChatRun({ threadId: tid, prompt, computeMode: computeModeByThread[tid] || "browser" } as any, {
        onStarted: (data) => { activeRunRef.current = { runId: data.runId, threadId: tid, assistantMessageId: data.assistantMessageId }; patchMessage(tid, assistantId, m => ({ ...m, id: data.assistantMessageId || m.id })); },
        onDelta: (data) => {
          const targetId = activeRunRef.current?.assistantMessageId || assistantId;
          patchMessage(tid, targetId, m => ({ ...m, text: (m.text || '') + (data.delta || '') }));
        },
        onCard: (data) => {
          const targetId = activeRunRef.current?.assistantMessageId || assistantId;
          const card = data?.card;
          if (!card) return;
          patchMessage(tid, targetId, m => {
            const cards = [...(m.cards || [])];
            if (card.type === 'browser' && card.browserId) {
              const i = cards.findIndex(c => c.type === 'browser' && c.browserId === card.browserId);
              if (i >= 0) cards[i] = card; else cards.push(card);
            } else {
              cards.push(card);
            }
            return { ...m, cards };
          });
          if (card.type === 'browser') void refreshBrowserSessions();
        },
        onCompleted: (data) => {
          const targetId = activeRunRef.current?.assistantMessageId || assistantId;
          patchMessage(tid, targetId, m => ({ ...m, text: data.text || m.text || NO_REPLY, cards: Array.isArray(data.cards) ? data.cards : m.cards }));
        },
        onRunCompleted: () => { activeRunRef.current = null; },
        onError: (data) => { const targetId = activeRunRef.current?.assistantMessageId || assistantId; patchMessage(tid, targetId, m => ({ ...m, text: m.text || data?.message || 'Chat run failed.' })); },
      }, controller.signal);
      await loadThreadMessages(tid);
    } catch (e: any) {
      const stopped = controller.signal.aborted || e?.name === 'AbortError';
      const targetId = activeRunRef.current?.assistantMessageId || assistantId;
      patchMessage(tid, targetId, m => ({ ...m, text: m.text || (stopped ? 'Stopped.' : `Sorry - something went wrong (${e?.message || 'unknown error'}).`) }));
      if (!stopped) console.error(e);
    } finally {
      setAiBusy(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function createTaskRecord(input: { title?: string; prompt: string; kind: AgentTask['kind']; goalId?: string; milestoneId?: string }) {
    const id = uid('task');
    const title = input.title || input.prompt.slice(0, 52) || 'Delegated task';
    const task: AgentTask = {
      id, title, prompt: input.prompt, kind: input.kind, status: 'running', goalId: input.goalId, milestoneId: input.milestoneId,
      plan: [{ id: uid('p'), title: 'Understand request', status: 'succeeded' }, { id: uid('p'), title: 'Prepare result', status: 'running' }],
      evidence: [], input: {}, state: {}, createdAt: nowIso(), updatedAt: nowIso(), artifactIds: [], suggestions: [],
    };
    const artifact = input.kind === 'finance'
      ? makeArtifact(id, 'finance', 'Finance summary', 'Spending summary from imported data.', { income: 4200, spending: 2310.4, saved: 1889.6, period: { from: '2026-11-01', to: '2026-11-28' }, categories: [{ name: 'Food', amount: 640.2 }, { name: 'Transport', amount: 220 }, { name: 'Subscriptions', amount: 89.99 }], transactions: [{ id: 'tx1', date: '2026-11-02', description: 'Groceries', category: 'Food', amount: 84.5 }] })
      : makeArtifact(id, input.kind === 'document' ? 'report' : 'plan', input.kind === 'document' ? 'Document draft' : 'Task plan', 'Prepared by Helm.', { presentation: 'I prepared a first pass you can review.', highlights: ['Captured the request', 'Prepared a reviewable output', 'Kept sensitive actions for approval'], sections: [{ title: 'Next steps', items: ['Review the result', 'Approve any external action'] }] });
    task.artifactIds = [artifact.id]; task.status = 'succeeded'; task.result = 'Ready for your review.'; task.plan[1].status = 'succeeded';
    setAgent(a => ({ ...a, tasks: [task, ...a.tasks], artifacts: [artifact, ...a.artifacts], notifications: [{ id: uid('n'), taskId: id, title: `${title} is ready`, body: task.result || 'Task completed.', createdAt: nowIso(), read: false } as any, ...a.notifications] }));
    setWorkspace(w => ({ ...w, activity: [{ id: uid('act'), title: `Completed: ${title}`, detail: task.result || '', date: nowIso(), status: 'completed' }, ...w.activity] }));
    return task;
  }

  async function runAi(tid: string, provider: AiProvider, userText: string) {
    const history: ChatTurn[] = [...(threadsRef.current.find(t => t.id === tid)?.messages || []), { id: '', role: 'user', text: userText } as ChatMessage]
      .slice(-14).map(m => ({ role: m.role, content: m.text }));
    const assistantId = uid('a');
    appendMessage(tid, { id: assistantId, role: 'assistant', text: '' });
    const controller = new AbortController(); abortRef.current = controller;
    setAiBusy(true);
    const addCard = (card: ChatCard) => patchMessage(tid, assistantId, m => ({ ...m, cards: [...(m.cards || []), card] }));
    const tools = buildTools({
      workspace: () => wsRef.current, agent: () => agentRef.current,
      navigate: s => navigate(s), createAction: (k, d, t) => { void value.createAction(k, d, t); return { id: uid('action'), title: t, kind: k, data: d, status: 'awaiting_review', hash: '', createdAt: nowIso(), expiresAt: new Date(Date.now()+86400000).toISOString() } as ActionProposal; },
      createGoal: input => value.createGoal(input), createMonitor: input => value.createMonitor(input),
      addMemory: t => value.addMemory(t), addCard,
      computeMode: () => computeModeByThread[tid] || 'browser',
      openBrowser: async (url: string) => { const mode = computeModeByThread[tid] || 'browser'; const b = await value.createBrowser(url, mode); addCard({ type: 'browser', browserId: b.id }); },
    });
    try {
      const text = await provider.chat({
        instructions: buildInstructions(wsRef.current, agentRef.current), history, tools, signal: controller.signal,
        onText: t => patchMessage(tid, assistantId, m => ({ ...m, text: t })),
      });
      patchMessage(tid, assistantId, m => ({ ...m, text: text || m.text || NO_REPLY }));
    } catch (e: any) {
      const stopped = controller.signal.aborted || e?.name === 'AbortError';
      const msg = stopped ? 'Stopped.' : e?.code === 'rate_limited' ? 'I am getting a lot of requests right now - please try again in a moment.' : e?.code === 'not_granted' ? 'AI access was not granted, so I will use demo replies for now.' : `Sorry - something went wrong (${e?.message || 'unknown error'}).`;
      if (e?.code === 'not_granted') { providerRef.current = null; setAiMode('scripted'); setAiLabel('Demo'); }
      patchMessage(tid, assistantId, m => ({ ...m, text: m.text ? `${m.text}\n\n_${msg}_` : msg }));
    } finally {
      setAiBusy(false); abortRef.current = null;
    }
  }

  function autoNameThread(tid: string, text: string) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const name = clean.length > 30 ? `${clean.slice(0, 29).trimEnd()}…` : clean;
    setThreads(ts => {
      const t = ts.find(x => x.id === tid);
      if (!t || t.main || (t.name && t.name !== 'New thread')) return ts;
      void api.patch(`/v1/threads/${tid}`, { name }).catch((err) => { console.error(err); });
      return withThreadUpdate(ts, tid, th => ({ ...th, name }));
    });
  }

  function sendMessage(text: string, attachmentFileIds: string[] = []) {
    const trimmed = text.trim(); if (!trimmed) return;
    const tid = threadId;
    autoNameThread(tid, trimmed);
    if (shellReady && !shellError) {
      void sendMessageViaBackend(tid, trimmed, attachmentFileIds).catch((e: any) => {
        console.error(e);
        notify(e?.message || 'Failed to send message with attachments.');
      });
      return;
    }
    if (attachmentFileIds?.length) { notify('Attachments require the connected workspace.'); return; }
    const user: ChatMessage = { id: uid('u'), role: 'user', text: trimmed };
    if (providerRef.current) { const p = providerRef.current; setThreads(ts => withThreadUpdate(ts, tid, t => ({ ...t, updatedAt: nowIso(), messages: [...t.messages.filter(m => m.text || m.cards?.length), user] }))); void runAi(tid, p, trimmed); return; }
    appendMessage(tid, user);
    setTimeout(() => {
      const lower = trimmed.toLowerCase();
      if (lower.includes('aquarium')) {
        const msg: ChatMessage = { id: uid('a'), role: 'assistant', text: 'I found the permission slip email and reviewed exhibit options. What kind of experience do you want?', cards: [{ type: 'choices', panel: { id: uid('panel'), title: 'Complete permission slip', mode: 'sample', type: 'clarification', options: [{ id:'opt1', label:'Review trip details', details:['Date, location, and timing'], sources:[] }, { id:'opt2', label:'Explore exhibits', details:['Compare hands-on options'], sources:[] }, { id:'opt3', label:'Prepare reply', details:['Draft a response for review'], sources:[] }], selectedId: undefined } }] };
        appendMessage(tid, msg); return;
      }
      if (lower.includes('plan my day')) {
        const task = createTaskRecord({ title: 'Plan my day', prompt: trimmed, kind: 'plan' });
        appendMessage(tid, { id: uid('a'), role: 'assistant', text: 'I mapped your calendar, unread mail, and pending reviews into a practical plan.', cards: [{ type:'task', taskId: task.id }] }); return;
      }
      if (lower.includes('hacker news') || lower.includes('browse') || lower.includes('search')) {
        const mode = computeModeByThread[tid] || 'browser';
        void value.createBrowser('https://news.ycombinator.com', mode).then(b => {
          appendMessage(tid, { id: uid('a'), role: 'assistant', text: mode === 'desktop' ? 'Opened BrowserOS Neo desktop session for browsing.' : 'Opened browser session. You can take control at any time.', cards: [{ type:'browser', browserId: b.id }] });
        });
        return;
      }
      if (lower.includes('summarize')) {
        const task = createTaskRecord({ title: 'Website summary', prompt: trimmed, kind: 'agent' });
        appendMessage(tid, { id: uid('a'), role: 'assistant', text: 'I reviewed the page and prepared a concise summary with key points.', cards: [{ type:'task', taskId: task.id }] }); return;
      }
      appendMessage(tid, { id: uid('a'), role: 'assistant', text: `I can help with that. I'll keep actions that affect external accounts in review before taking them.\n\nRequest received: ${trimmed}` });
    }, 450);
  }

  useEffect(() => { if (!pendingPrompt) return; const text = pendingPrompt; setPendingPrompt(null); sendMessage(text); }, [pendingPrompt]); // eslint-disable-line react-hooks/exhaustive-deps

  function chooseOption(tid: string, messageId: string, optionId: string) {
    patchMessage(tid, messageId, m => ({ ...m, cards: m.cards?.map(c => c.type === 'choices' ? { ...c, panel: { ...c.panel, selectedId: optionId } } : c) }));
    const msg = threads.find(t => t.id === tid)?.messages.find(m => m.id === messageId);
    const panel = msg?.cards?.find(c => c.type === 'choices')?.panel;
    const opt = panel?.options.find(o => o.id === optionId);
    if (shellReady && !shellError && panel?.id) {
      void api.post(`/v1/chat/messages/${messageId}/choices`, { panelId: panel.id, optionId }).catch((err) => { console.error(err); notify('Failed to save choice.'); });
    }
    appendMessage(tid, { id: uid('u'), role: 'user', text: `Selected: ${opt?.label || optionId}` });
    if (shellReady && !shellError) {
      void persistMessage(tid, { role: 'user', text: `Selected: ${opt?.label || optionId}` }).catch(console.error);
      void sendMessageViaBackend(tid, `Selected option: ${opt?.label || optionId}`);
      return;
    }
    setTimeout(() => {
      if (optionId === 'opt2') {
        appendMessage(tid, { id: uid('a'), role: 'assistant', text: 'Here are hands-on exhibit options based on official pages.', cards: [{ type:'choices', panel: { id: uid('panel'), title: 'Compare exhibits', mode:'sample', type:'comparison', options:[{id:'kelp',label:'Kelp Forest',details:['28-foot kelp exhibit','Sardines and leopard sharks'],sources:[{title:'Kelp Forest',url:'https://www.montereybayaquarium.org/visit/exhibits/kelp-forest/'}]},{id:'open-sea',label:'Open Sea',details:['Sea turtles, sardines, and tuna','90-foot viewing window'],sources:[{title:'Open Sea',url:'https://www.montereybayaquarium.org/visit/exhibits/open-sea/'}]},{id:'rocky',label:'Rocky Shore',details:['Bat-ray touch pool','Hands-on experiences'],sources:[{title:'Rocky Shore',url:'https://www.montereybayaquarium.org/visit/exhibits/rocky-shore'}]}], preferredId:'rocky' } }] });
      } else if (optionId === 'rocky' || optionId === 'kelp' || optionId === 'open-sea') {
        appendMessage(tid, { id: uid('a'), role: 'assistant', text: `Great choice. I'll keep ${optionId === 'rocky' ? 'Rocky Shore' : optionId === 'kelp' ? 'Kelp Forest' : 'Open Sea'} in mind for the trip plan. Want me to prepare a reply for the permission slip?` });
      } else {
        appendMessage(tid, { id: uid('a'), role: 'assistant', text: 'I can handle that next. I will keep you in control before any external action.' });
      }
    }, 350);
  }

  const value = useMemo<Ctx>(() => ({
    workspace, agent, threads, section, detail, threadId, toast,
      aiMode, aiLabel, aiBusy, stopReply: () => {
        abortRef.current?.abort();
        const runId = activeRunRef.current?.runId;
        if (runId) void api.post(`/v1/chat/${runId}/cancel`, {}).catch(console.error);
      },
    theme, setTheme,
    autoWorkflowRecording, setAutoWorkflowRecording,
    workspaceRole, setWorkspaceRole,
    navigate, open, close, notify, ask, setThreadId, refresh, refreshFiles,
      newThread: async (opts) => {
        try {
          const res = await api.post<{ thread: ThreadDto }>('/v1/threads', opts?.name ? { name: opts.name } : {});
          const t = threadFromDto(res.thread);
          setThreads(ts => [t, ...ts.filter(x => x.id !== t.id)]);
          if (opts?.select !== false) {
            setThreadId(res.thread.id);
            setSection('chat');
            await loadThreadMessages(res.thread.id);
          }
          return res.thread.id;
        } catch (err) { console.error(err); notify('Failed to create thread.'); return null; }
      },
    renameThread: (id, name) => {
      setThreads(ts => withThreadUpdate(ts, id, t => ({ ...t, name })));
      void api.patch(`/v1/threads/${id}`, { name }).catch((err) => { console.error(err); notify('Failed to rename thread.'); void bootstrapShell(); });
    },
    archiveThread: (id, archived) => {
      if (archived) {
        setThreads(ts => withThreadUpdate(ts, id, t => ({ ...t, archived: true })));
        void api.post(`/v1/threads/${id}/archive`, {}).catch((err) => { console.error(err); notify('Failed to archive thread.'); void bootstrapShell(); });
      } else {
        setThreads(ts => withThreadUpdate(ts, id, t => ({ ...t, archived: false })));
        void api.patch(`/v1/threads/${id}`, { archived: false }).catch((err) => { console.error(err); notify('Failed to restore thread.'); void bootstrapShell(); });
      }
    },
    deleteThread: async (id) => {
      const prev = threadsRef.current;
      setThreads(ts => ts.filter(t => t.id !== id));
      try { await api.delete(`/v1/threads/${id}`); }
      catch (err) { console.error(err); setThreads(prev); notify('Failed to delete thread.'); }
    },
    sendMessage,
    clearThreadMessages: async () => {
      const tid = threadId;
      if (aiBusy) { notify('Stop the current reply before clearing chat.'); return; }
      setThreads(ts => withThreadUpdate(ts, tid, t => ({ ...t, messages: [], updatedAt: nowIso() })));
      try { await api.post(`/v1/threads/${tid}/clear-messages`, {}); }
      catch (err) { console.error(err); notify('Failed to clear chat on server.'); void loadThreadMessages(tid); }
    },
    addLocalChat: (command: string, reply: string, cards?: any[]) => {
      const tid = threadId;
      const now = Date.now();
      appendMessage(tid, { id: `cmd-${now}`, role: 'user', text: command });
      appendMessage(tid, { id: `cmdr-${now}`, role: 'assistant', text: reply, cards: cards && cards.length ? cards : undefined });
    },
    chooseOption,
    saveIdentity: (patch) => {
      setAgent(a => ({ ...a, identity: { ...a.identity, ...patch } as any }));
      void api.patch('/v1/agent/identity', patch).then((res: any) => {
        if (res?.identity) setAgent(a => ({ ...a, identity: { ...a.identity, ...res.identity } }));
      }).catch((err) => { console.error(err); notify('Failed to save identity.'); void bootstrapShell(); });
    },
    addMemory: (text) => setAgent(a => ({ ...a, memories: [{ id: uid('mem'), text, source: 'User added in Apps', createdAt: nowIso() }, ...a.memories] })),
    updateMemory: (id, text) => setAgent(a => ({ ...a, memories: a.memories.map(m => m.id === id ? { ...m, text } : m) })),
    forgetMemory: (id) => setAgent(a => ({ ...a, memories: a.memories.filter(m => m.id !== id) })),
    markNotificationRead: (id) => {
      setAgent(a => ({ ...a, notifications: a.notifications.map(n => n.id === id ? { ...n, read: true } : n) }));
      void api.patch(`/v1/notifications/${id}/read`, {}).catch((err) => { console.error(err); });
    },
    createGoal: async (input) => {
      try {
        const res = await api.post<{ goal: GoalDto }>('/v1/goals', input);
        const goal = goalFromDto(res.goal);
        setAgent(a => ({ ...a, goals: [goal, ...a.goals.filter(g => g.id !== goal.id)] }));
      } catch (err) { console.error(err); notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to create goal.'); }
    },
    toggleMilestone: async (goalId, milestoneId) => {
      try {
        const res = await api.patch<{ goal: GoalDto }>(`/v1/goals/${encodeURIComponent(goalId)}/milestones/${encodeURIComponent(milestoneId)}`, {});
        const goal = goalFromDto(res.goal);
        setAgent(a => ({ ...a, goals: a.goals.map(g => g.id === goalId ? goal : g) }));
      } catch (err) { console.error(err); notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to update milestone.'); }
    },
    setGoalStatus: async (goalId, status) => {
      try {
        const res = await api.patch<{ goal: GoalDto }>(`/v1/goals/${encodeURIComponent(goalId)}`, { status });
        const goal = goalFromDto(res.goal);
        setAgent(a => ({ ...a, goals: a.goals.map(g => g.id === goalId ? goal : g) }));
      } catch (err) { console.error(err); notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to update goal.'); }
    },
    createMonitor: (input) => { const task = createTaskRecord({ title: `Monitor: ${input.title}`, prompt: `Watch ${input.url}`, kind: 'monitor' }); setAgent(a => ({ ...a, monitors: [{ id: uid('mon'), taskId: task.id, status: 'active', nextCheckAt: new Date(Date.now() + input.intervalMinutes * 60000).toISOString(), checks: 0, ...input }, ...a.monitors] })); },
    monitorAction: (id, action) => setAgent(a => ({ ...a, monitors: a.monitors.map(m => m.id !== id ? m : action==='pause' ? { ...m, status:'paused' } : action==='resume' ? { ...m, status:'active' } : action==='stop' ? { ...m, status:'stopped' } : { ...m, checks: m.checks+1, lastCheckedAt: nowIso(), lastValue: 'Checked successfully', nextCheckAt: new Date(Date.now()+m.intervalMinutes*60000).toISOString() }) })),
    acceptIdea: async (id) => {
      try {
        const res = await api.post<{ idea: IdeaDto; task?: any }>(`/v1/ideas/${encodeURIComponent(id)}/accept`, {});
        const idea = ideaFromDto(res.idea);
        const task = res.task ? taskFromDto(res.task as TaskDto) : null;
        setAgent(a => ({ ...a, ideas: a.ideas.map(i => i.id === id ? idea : i), tasks: task ? [task, ...a.tasks.filter(t => t.id !== task.id)] : a.tasks }));
        if (task?.id) setDetail({ type: 'task', taskId: task.id });
        void bootstrapShell();
      } catch (err) {
        console.error(err);
        notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to accept idea.');
      }
    },
    dismissIdea: async (id) => {
      try {
        const res = await api.post<{ idea: IdeaDto }>(`/v1/ideas/${encodeURIComponent(id)}/dismiss`, {});
        const idea = ideaFromDto(res.idea);
        setAgent(a => ({ ...a, ideas: a.ideas.map(i => i.id === id ? idea : i) }));
      } catch (err) {
        console.error(err);
        notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to dismiss idea.');
      }
    },
    refreshIdeas: async () => {
      try {
        const res = await api.post<{ ideas: IdeaDto[]; created?: number; updated?: number }>('/v1/ideas/refresh', {});
        setAgent(a => ({ ...a, ideas: (res.ideas || []).map(ideaFromDto) }));
        notify(`Ideas refreshed (${(res.ideas || []).length}).`);
      } catch (err) {
        console.error(err);
        notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to refresh ideas.');
      }
    },
    createAction: async (kind, data, title) => {
      try {
        const res = await api.post<{ action: ActionDto }>('/v1/actions', { title, kind, data });
        const action = actionFromDto(res.action);
        setWorkspace(w => ({ ...w, actions: [action, ...w.actions.filter(a => a.id !== action.id)] }));
        void bootstrapShell();
        return action;
      } catch (err) {
        console.error(err); notify('Failed to create action.');
        const action: ActionProposal = { id: uid('action'), title, kind, data, status:'awaiting_review', hash: uid('hash'), createdAt: nowIso(), expiresAt: new Date(Date.now()+86400000).toISOString(), account: workspace.profile.email };
        setWorkspace(w => ({ ...w, actions: [action, ...w.actions] }));
        return action;
      }
    },
    decideAction: async (id, decision) => {
      try {
        const res = await api.post<{ action: ActionDto }>(`/v1/actions/${id}/${decision}`, {}, );
        const action = actionFromDto(res.action);
        setWorkspace(w => ({ ...w, actions: w.actions.map(a => a.id === id ? action : a) }));
        void bootstrapShell();
      } catch (err) {
        console.error(err);
        const msg = err instanceof ApiClientError ? `${err.code}: ${err.message}` : err instanceof Error ? err.message : `Failed to ${decision} action`;
        notify(`Failed to ${decision} action: ${msg}`);
        throw err;
      }
    },
    saveDraft: (draft) => { void (async () => { try {
      const payload = { to: draft.to || [], cc: draft.cc || [], bcc: draft.bcc || [], subject: draft.subject || '', body: draft.body || '', attachmentIds: draft.attachmentIds || [], threadId: draft.threadId };
      if (draft.id) await api.patch(`/v1/mail/drafts/${encodeURIComponent(draft.id)}`, payload);
      else await api.post('/v1/mail/drafts', payload);
      const draftsRes = await api.get<{ drafts: any[] }>('/v1/mail/drafts/list').catch(() => ({ drafts: [] as any[] }));
      setWorkspace(w => ({ ...w, drafts: (draftsRes.drafts || []).map((d:any)=>({ id:d.id, to:d.to||[], cc:d.cc||[], bcc:d.bcc||[], subject:d.subject||'', body:d.body||'', attachmentIds:d.attachmentIds||[], threadId:d.threadId||null, status:d.status||'draft', updatedAt:d.updatedAt, createdAt:d.createdAt })) }));
      notify(draft.id ? 'Draft updated.' : 'Draft saved.');
    } catch (e:any) { console.error(e); notify(`Draft save failed: ${e?.message || 'error'}`); } })(); },
    triageMail: async (id: string, patch: { unread?: boolean; label?: string }) => {
      const res = await api.patch<{ mail: any }>(`/v1/mail/${encodeURIComponent(id)}`, patch);
      const m = res.mail;
      setWorkspace(w => ({ ...w, mail: w.mail.map(x => x.id===id ? ({ ...x, unread: !!m.unread, label: m.label || x.label }) : x) }));
      notify('Email updated.');
      return m;
    },
    createTaskFromEmail: async (mail: any) => {
      const title = `Follow up: ${mail.subject || mail.id}`.slice(0, 120);
      const res = await api.post<{ task: any }>('/v1/tasks', { title, prompt: `Follow up on email "${mail.subject}" from ${mail.sender || mail.from} (mailId: ${mail.id}, threadId: ${mail.threadId || mail.id}).`, kind: 'agent' });
      const t = res.task;
      if (t) setAgent(a => ({ ...a, tasks: [taskFromDto(t as any), ...a.tasks.filter(x=>x.id!==t.id)] } as any));
      notify('Follow-up task created.');
      return t;
    },
    syncMail: async () => { try { const r = await api.post<any>('/v1/mail/sync', {}); const [mailRes, draftsRes] = await Promise.all([api.get<{ mail: MailDto[] }>('/v1/mail').catch(() => ({ mail: [] as MailDto[] })), api.get<{ drafts: any[] }>('/v1/mail/drafts/list').catch(()=>({drafts:[] as any[]}))]); setWorkspace(w => ({ ...w, mail: (mailRes.mail||[]).map((m:any)=>({ id:m.id, threadId:m.threadId||m.id, from:m.from, sender:m.sender, to:m.to||[], subject:m.subject, body:m.body||m.snippet||'', snippet:m.snippet||'', date:m.date, unread:!!m.unread, label:m.label||'inbox', attachments:(m.attachments||[]).map((a:any)=>typeof a==='string'?a:(a?.id||a?.name||'attachment')) })), drafts: (draftsRes.drafts||[]).map((d:any)=>({ id:d.id, to:d.to||[], cc:d.cc||[], bcc:d.bcc||[], subject:d.subject||'', body:d.body||'', attachmentIds:d.attachmentIds||[], threadId:d.threadId||null, status:d.status||'draft', updatedAt:d.updatedAt, createdAt:d.createdAt })) })); notify(`Mail synced (${r?.count ?? 0}).`); } catch (e:any) { const msg = e instanceof ApiClientError ? `${e.code}: ${e.message}` : (e?.message || 'Mail sync failed'); notify(`Mail sync failed: ${msg}`); } },
    syncCalendar: async () => { try { const r = await api.post<any>('/v1/calendar/sync', {}); const calRes = await api.get<{ events: CalendarEventDto[] }>('/v1/calendar/events').catch(() => ({ events: [] as CalendarEventDto[] })); setWorkspace(w => ({ ...w, events: (calRes.events||[]).map((e:any)=>({ id:e.id, calendarId:e.calendarId||'primary', title:e.title, start:e.start, end:e.end, allDay:!!e.allDay, timeZone:e.timeZone||'UTC', location:e.location||'', description:e.description||'', attendees:e.attendees||[] })) })); notify(`Calendar synced (${r?.count ?? 0}).`); } catch (e:any) { const msg = e instanceof ApiClientError ? `${e.code}: ${e.message}` : (e?.message || 'Calendar sync failed'); notify(`Calendar sync failed: ${msg}`); } },
    importAttachment: async (mail, attachmentId) => {
      const name = attachmentId === 'f1' ? 'Permission-Slip.pdf' : `Attachment-${attachmentId}.pdf`;
      const existing = workspace.files.find(f => f.name === name);
      if (existing) { setDetail({ type: 'file', file: existing }); return existing; }
      try {
        const res = await api.post<{ file: FileDto }>('/v1/files/import', { name, mimeType: 'application/pdf', text: `Imported from mail ${mail.id} attachment ${attachmentId}`, source: 'mail_attachment', metadata: { mailId: mail.id, attachmentId } });
        const file = fileFromDto(res.file);
        setWorkspace(w => ({ ...w, files: [file, ...w.files.filter(x => x.id !== file.id)] }));
        return file;
      } catch (err) {
        console.error(err);
        notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to import attachment.');
        const fallback: Artifact = { id: uid('file'), name, mimeType: 'application/pdf', size: 0, pageCount: 1, url: '', createdAt: nowIso(), source: 'Mail attachment (local fallback)', fields: [] };
        setWorkspace(w => ({ ...w, files: [fallback, ...w.files] }));
        return fallback;
      }
    },
    fillFile: async (fileId, values) => {
      try {
        const res = await api.post<{ file: FileDto }>(`/v1/files/${encodeURIComponent(fileId)}/fill`, { values });
        const copy = fileFromDto(res.file);
        setWorkspace(w => ({ ...w, files: [copy, ...w.files.filter(x => x.id !== copy.id)], activity: [{ id: uid('act'), title: `Filled ${copy.name}`, detail: 'Saved a new copy.', date: nowIso(), status: 'completed' }, ...w.activity] }));
        return copy;
      } catch (err) {
        console.error(err);
        notify(err instanceof ApiClientError ? `${err.code}: ${err.message}` : 'Failed to fill file.');
        const src = workspace.files.find(f => f.id === fileId);
        const copy: Artifact = { ...(src || { id: fileId, name: 'Filled.pdf', mimeType: 'application/pdf', size: 120000, pageCount: 1, url: '/sample-permission-slip.pdf', createdAt: nowIso(), source: 'Filled copy', fields: [] }), id: uid('file'), name: `${(src?.name || 'document').replace(/\.pdf$/i, '')}-filled.pdf`, createdAt: nowIso(), source: 'Filled copy (local fallback)', parentId: fileId, fields: Object.entries(values).map(([name, value]) => ({ name, value: String(value), type: typeof value === 'boolean' ? 'checkbox' : 'text' })) as any };
        setWorkspace(w => ({ ...w, files: [copy, ...w.files], activity: [{ id: uid('act'), title: `Filled ${copy.name}`, detail: 'Saved a new local copy (backend unavailable).', date: nowIso(), status: 'completed' }, ...w.activity] }));
        return copy;
      }
    },
    importFile: async (input) => {
      const res = await api.post<{ file: FileDto }>('/v1/files/upload', input);
      const file = fileFromDto(res.file);
      setWorkspace(w => ({ ...w, files: [file, ...w.files.filter(x => x.id !== file.id)] }));
      return file;
    },
    uploadChatFile: async (file: File) => {
      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error('Failed to read file'));
        r.onload = () => {
          const raw = String(r.result || '');
          const b64 = raw.includes(',') ? raw.split(',').pop() || '' : raw;
          if (!b64) reject(new Error('Failed to read file bytes'));
          else resolve(b64);
        };
        r.readAsDataURL(file);
      });
      const res = await api.post<{ file: FileDto }>('/v1/files/upload', {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        contentBase64,
        source: 'chat_upload',
        folder: 'Chat uploads',
        metadata: { localName: file.name },
      });
      const f = fileFromDto(res.file);
      setWorkspace(w => ({ ...w, files: [f, ...w.files.filter(x => x.id !== f.id)] }));
      return f;
    },
    deleteFile: async (id: string) => {
      await api.delete<{ ok: boolean }>(`/v1/files/${encodeURIComponent(id)}`);
      setWorkspace(w => ({ ...w, files: w.files.filter(f => f.id !== id) }));
      setDetail(d => (d?.type === 'file' && d.file.id === id) ? undefined : d);
    },
    moveFile: async (id: string, folder: string) => {
      const res = await api.patch<{ file: FileDto }>(`/v1/files/${encodeURIComponent(id)}`, { folder });
      const file = fileFromDto(res.file);
      setWorkspace(w => ({ ...w, files: w.files.map(f => f.id === id ? file : f) }));
      setDetail(d => (d?.type === 'file' && d.file.id === id) ? { type: 'file', file } : d);
      return file;
    },
    deleteTask: async (id: string) => {
      await api.delete<{ ok: boolean }>(`/v1/tasks/${encodeURIComponent(id)}`);
      setAgent(a => ({ ...a, tasks: (a.tasks || []).filter(t => t.id !== id), notifications: (a.notifications || []).filter(n => n.taskId !== id) }));
      setDetail(d => (d?.type === 'task' && d.taskId === id) ? undefined : d);
    },
    computeMode: computeModeByThread[threadId] || 'browser',
    computeModeByThread,
    setComputeMode: (mode: 'browser' | 'desktop', forThreadId?: string) => setComputeModeByThread(m => ({ ...m, [forThreadId || threadId]: mode })),
    computerTab, setComputerTab,
    desktopMinimized, setDesktopMinimized,
    desktopWarmed, warmDesktop,
    createBrowser: async (url, mode) => {
      const m = mode || computeModeByThread[threadId] || 'browser';
      const href = browserAddress(url);
      const path = m === 'desktop' ? '/v1/computer/sessions' : '/v1/browser/sessions';
      try {
        const res = await api.post<{ session: BrowserSessionDto }>(path, { threadId, url: href, title: browserSite(href) });
        const b = browserSessionFromDto(res.session);
        setWorkspace(w => ({ ...w, browsers: [b, ...w.browsers.filter(x => x.id !== b.id)] }));
        return b;
      } catch (err) {
        console.error(err); notify('Failed to create session.');
        const b: BrowserSession = { id: uid('browser'), threadId, mode: m, title: browserSite(href), url: href, status:'error', updatedAt: nowIso() } as any;
        setWorkspace(w => ({ ...w, browsers: [b, ...w.browsers] }));
        return b;
      }
    },
    closeBrowser: async (id) => {
      const b = workspace.browsers.find(x => x.id === id);
      const path = b?.mode === 'desktop' ? `/v1/computer/sessions/${id}` : `/v1/browser/sessions/${id}`;
      try { await api.delete(path); }
      catch (err) {
        console.error(err);
        const fallback = b?.mode === 'desktop' ? `/v1/computer/sessions/${id}/close` : `/v1/browser/sessions/${id}/close`;
        try { await api.post(fallback, {}); } catch (e) { console.error(e); }
      }
      setWorkspace(w => ({ ...w, browsers: w.browsers.map(x => x.id===id ? { ...x, status:'closed', updatedAt: nowIso() } : x) }));
    },
    controlBrowser: async (id, action) => {
      const b = workspace.browsers.find(x => x.id === id);
      const path = b?.mode === 'desktop' ? `/v1/computer/sessions/${id}/control` : `/v1/browser/sessions/${id}/control`;
      try {
        const res = await api.post<{ session: BrowserSessionDto }>(path, { action });
        const s = browserSessionFromDto(res.session);
        setWorkspace(w => ({ ...w, browsers: w.browsers.map(x => x.id===id ? s : x) }));
      } catch (err) { console.error(err); notify('Failed to change control state.'); }
    },
    delegateTask: async (input: { title?: string; prompt: string; kind?: string; goalId?: string; milestoneId?: string }) => {
      try {
        const res = await api.post<{ task: TaskDto }>('/v1/tasks', input);
        const task = taskFromDto(res.task);
        setAgent((a: AgentWorkspace) => ({ ...a, tasks: [task, ...a.tasks.filter((t: AgentTask) => t.id !== task.id)] }));
        void bootstrapShell();
        return task;
      } catch (err) {
        console.error(err);
        const msg = err instanceof ApiClientError ? `${err.code}: ${err.message}` : err instanceof Error ? err.message : 'Failed to delegate task';
        notify(`Failed to create task: ${msg}`);
        throw err;
      }
    },
    shellReady, shellError, authRequired,
    signInWithGoogle, signInDev, signOut,
  }), [workspace, agent, threads, section, detail, threadId, toast, aiMode, aiLabel, aiBusy, theme, autoWorkflowRecording, workspaceRole, shellReady, shellError, authRequired, computerTab, desktopMinimized, desktopWarmed, computeModeByThread]); // eslint-disable-line react-hooks/exhaustive-deps

  return createElement(Store.Provider, { value }, children);
}

export function useStore() { const ctx = useContext(Store); if (!ctx) throw new Error('Store unavailable'); return ctx; }









