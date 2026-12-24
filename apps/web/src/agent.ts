// @ts-nocheck
import type { AgentTool } from './ai';
import type { ActionProposal, AgentWorkspace, ChatCard, Monitor, Section, Workspace } from './types';

export type AgentApi = {
  workspace: () => Workspace;
  agent: () => AgentWorkspace;
  navigate: (s: Section) => void;
  createAction: (kind: ActionProposal['kind'], data: Record<string, unknown>, title: string) => ActionProposal;
  createGoal: (input: { title: string; description: string; category: string; milestones: string[] }) => void;
  createMonitor: (input: Omit<Monitor, 'id' | 'taskId' | 'status' | 'nextCheckAt' | 'checks'>) => void;
  addMemory: (text: string) => void;
  addCard: (card: ChatCard) => void;
  computeMode: () => 'browser' | 'desktop';
  openBrowser: (url: string) => Promise<void>;
};

const SECTIONS = ['today', 'chat', 'activity', 'ideas', 'goals', 'apps', 'mail', 'calendar', 'computer', 'files'];
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}` : s);

export function buildInstructions(w: Workspace, a: AgentWorkspace): string {
  const now = new Date();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const snapshot = {
    now: now.toString(),
    timeZone: tz,
    user: w.profile,
    unreadMail: w.mail.filter(m => m.unread).length,
    mail: w.mail.slice(0, 15).map(m => ({ id: m.id, from: `${m.sender} <${m.from}>`, subject: m.subject, date: m.date, unread: m.unread, preview: clip(m.body.replace(/\s+/g, ' '), 160), attachments: m.attachments })),
    calendar: w.events.map(e => ({ id: e.id, title: e.title, start: e.start, end: e.end, location: e.location })),
    awaitingApproval: w.actions.filter(x => x.status === 'awaiting_review').map(x => ({ id: x.id, title: x.title })),
    files: w.files.map(f => ({ id: f.id, name: f.name, pages: f.pageCount })),
    goals: a.goals.map(g => ({ title: g.title, status: g.status, milestones: g.milestones.map(m => `${m.done ? '[x]' : '[ ]'} ${m.title}`) })),
    tracking: a.monitors.filter(m => m.status !== 'stopped').map(m => ({ title: m.title, url: m.url, condition: m.condition })),
    tasks: a.tasks.slice(0, 5).map(t => ({ title: t.title, status: t.status, question: t.question })),
    memories: a.memories.map(m => m.text),
  };
  return [
    `You are ${a.identity.name}, a personal workspace assistant for lawyers inside the HelmUI app. Your tone is ${a.identity.tone}.`,
    `Be genuinely useful and specific to the user's actual data below. Keep answers short and scannable (markdown is rendered; use short bullet lists and bold for key items). Don't repeat the data back verbatim.`,
    `You can use tools to read full emails, draft emails, propose calendar events, create goals, track websites, remember preferences and open app screens.`,
    `IMPORTANT: You can never send email or change the calendar yourself. draft_email and propose_event create an approval card the user must confirm " say "ready for your approval", never "sent" or "added".`,
    `Only create goals, monitors or memories when the user asks for them. Use real ids/addresses from the data. If something isn't in the data, say so rather than inventing it.`,
    `<workspace>\n${JSON.stringify(snapshot, null, 1)}\n</workspace>`,
  ].join('\n');
}

export function buildTools(api: AgentApi): AgentTool[] {
  return [
    {
      name: 'read_email',
      description: 'Read the full body of an email by its id (from the workspace mail list).',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      execute: ({ id }) => {
        const m = api.workspace().mail.find(x => x.id === id);
        if (!m) throw new Error(`No email with id ${id}`);
        return { from: `${m.sender} <${m.from}>`, to: m.to, subject: m.subject, date: m.date, body: m.body, attachments: m.attachments };
      },
    },
    {
      name: 'search_email',
      description: 'Search emails by keyword in sender, subject or body.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      execute: ({ query }) => {
        const q = String(query).toLowerCase();
        return api.workspace().mail.filter(m => `${m.sender} ${m.from} ${m.subject} ${m.body}`.toLowerCase().includes(q))
          .map(m => ({ id: m.id, from: m.sender, subject: m.subject, date: m.date }));
      },
    },
    {
      name: 'draft_email',
      description: 'Prepare an email (new or reply) for the user to approve. It is NOT sent until the user approves it.',
      inputSchema: {
        type: 'object',
        properties: {
          to: { type: 'array', items: { type: 'string' }, description: 'Recipient email addresses' },
          subject: { type: 'string' },
          body: { type: 'string', description: 'Plain-text body, signed with the user\'s first name' },
          replyToEmailId: { type: 'string', description: 'Optional id of the email being replied to' },
        },
        required: ['to', 'subject', 'body'],
      },
      execute: ({ to, subject, body, replyToEmailId }) => {
        const tos = (Array.isArray(to) ? to : [to]).map(String).filter(Boolean);
        if (!tos.length) throw new Error('At least one recipient is required');
        const action = api.createAction('email.send', { to: tos, cc: [], bcc: [], subject, body, attachmentIds: [], ...(replyToEmailId ? { replyTo: replyToEmailId } : {}) }, `Send email to ${tos.join(', ')}`);
        api.addCard({ type: 'review', actionId: action.id });
        return { status: 'awaiting_user_approval', actionId: action.id };
      },
    },
    {
      name: 'propose_event',
      description: 'Propose a new calendar event for the user to approve. Times are ISO 8601 in the user\'s time zone.',
      inputSchema: {
        type: 'object',
        properties: { title: { type: 'string' }, start: { type: 'string' }, end: { type: 'string' }, location: { type: 'string' }, description: { type: 'string' } },
        required: ['title', 'start', 'end'],
      },
      execute: ({ title, start, end, location, description }) => {
        const s = new Date(start), e = new Date(end);
        if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) throw new Error('start and end must be valid ISO dates');
        const action = api.createAction('calendar.create', { calendarId: 'primary', title, start: s.toISOString(), end: e.toISOString(), allDay: false, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, location: location || '', description: description || '', attendees: [] }, `Add "${title}" to calendar`);
        api.addCard({ type: 'review', actionId: action.id });
        return { status: 'awaiting_user_approval', actionId: action.id };
      },
    },
    {
      name: 'create_goal',
      description: 'Create a goal with optional milestones. Only when the user asks.',
      inputSchema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, category: { type: 'string' }, milestones: { type: 'array', items: { type: 'string' } } }, required: ['title'] },
      execute: ({ title, description, category, milestones }) => {
        api.createGoal({ title, description: description || '', category: category || 'Personal', milestones: Array.isArray(milestones) ? milestones : [] });
        return { ok: true };
      },
    },
    {
      name: 'track_website',
      description: 'Start watching a public web page for changes, specific text, or a price drop. Only when the user asks.',
      inputSchema: { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' }, condition: { type: 'string', enum: ['change', 'contains', 'price_below'] }, value: { type: 'string' }, intervalMinutes: { type: 'number' } }, required: ['title', 'url'] },
      execute: ({ title, url, condition, value, intervalMinutes }) => {
        api.createMonitor({ title, url, condition: condition || 'change', value: value || '', intervalMinutes: Number(intervalMinutes) || 30 });
        return { ok: true };
      },
    },
    {
      name: 'remember',
      description: 'Save a lasting preference or fact the user asked you to remember.',
      inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
      execute: ({ text }) => { api.addMemory(String(text)); return { ok: true }; },
    },
    {
      name: 'open_screen',
      description: `Open a screen in the app for the user. One of: ${SECTIONS.join(', ')}.`,
      inputSchema: { type: 'object', properties: { section: { type: 'string', enum: SECTIONS } }, required: ['section'] },
      execute: ({ section }) => { if (!SECTIONS.includes(section)) throw new Error('Unknown section'); api.navigate(section); return { ok: true }; },
    },
    {
      name: 'open_browser_session',
      description: 'Open a browser/desktop browsing session using the currently selected compute mode. Browser mode uses Playwright web session; Desktop mode uses BrowserOS Neo in KDE computer. No silent mode switch.',
      inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'http(s) URL to open' } }, required: ['url'] },
      execute: async ({ url }) => {
        const mode = api.computeMode();
        await api.openBrowser(String(url));
        return { ok: true, mode, provider: mode === 'desktop' ? 'kde-browseros-neo' : 'playwright-worker' };
      },
    },
  ];
}

