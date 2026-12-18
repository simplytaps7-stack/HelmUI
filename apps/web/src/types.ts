export type Section = 'chat' | 'activity' | 'workflow' | 'onesphere' | 'ideas' | 'goals' | 'library' | 'tasks' | 'memory' | 'computer' | 'apps' | 'mail' | 'calendar' | 'files' | 'connections' | 'today'
  | 'ed-overview' | 'ed-classes' | 'ed-students' | 'ed-timetable' | 'ed-lessons' | 'ed-assignments' | 'ed-attendance' | 'ed-assessments' | 'ed-progress' | 'ed-communication' | 'ed-resources'
  | 'ed-study' | 'ed-learning' | 'ed-assignments-student' | 'ed-exams' | 'ed-documents' | 'ed-scholarships' | 'ed-applications' | 'ed-student-communication' | 'ed-student-progress';
export type WorkspaceRole = 'teacher' | 'student';
export type WorkspaceMode = 'sample' | 'live';
export interface Mail {
  id: string; threadId: string; from: string; sender: string; to: string[]; subject: string; body: string; snippet?: string; date: string; unread: boolean; label: string; attachments: string[];
}
export interface CalendarEvent {
  id: string; calendarId: string; title: string; start: string; end: string; allDay: boolean; timeZone: string; location: string; description: string; attendees: string[];
}
export interface ArtifactField { name: string; value: string; type: 'text' | 'checkbox' | 'unsupported'; }
export interface DocumentDetectionInfo {
  documentType?: string; classification?: string; confidence?: 'high' | 'medium' | 'low' | string;
  reasons?: string[]; signature?: string | null; extension?: string; normalizedMimeType?: string;
}
export interface BusinessClassificationInfo {
  label?: string;
  confidenceScore?: number;
  confidenceBand?: 'high' | 'medium' | 'low' | 'unknown' | string;
  model?: string;
  method?: string;
  topMatches?: Array<{ label: string; score: number }>;
  evidence?: { chunksUsed?: number; chunkCount?: number; aggregation?: string };
  fallbackReason?: string | null;
  classifiedAt?: string;
}
export interface Artifact {
  id: string; name: string; mimeType: string; size: number; pageCount: number; url: string; createdAt: string; source: string; parentId?: string; folder?: string; fields?: ArtifactField[];
  documentType?: string; classification?: string; detection?: DocumentDetectionInfo;
  businessClassification?: BusinessClassificationInfo;
  processing?: { status: string; markdownGenerated?: boolean; error?: string; pageCount?: number };
}
export type ComputeMode = 'browser' | 'desktop';
export interface BrowserSession {
  id: string; threadId?: string | null; mode: ComputeMode; provider?: string;
  title: string; url: string; status: 'starting' | 'active' | 'waiting_human' | 'human_control' | 'agent_resumed' | 'closed' | 'error' | 'idle';
  controlState?: 'agent' | 'human' | 'paused'; updatedAt: string; previewUrl?: string; consoleUrl?: string; screenshot?: { artifactId?: string; url?: string; capturedAt?: string } | null;
}
export interface ActionProposal {
  id: string; title: string; kind: 'email.send' | 'calendar.create' | 'calendar.update' | 'calendar.delete';
  data: Record<string, unknown>; status: 'awaiting_review' | 'executing' | 'succeeded' | 'failed' | 'denied' | 'cancelled' | 'expired' | 'outcome_unknown';
  hash: string; createdAt: string; expiresAt: string; result?: string; error?: string; account?: string;
}
export interface ActivityEntry { id: string; title: string; detail: string; date: string; status: string; actionId?: string; }
export interface Connection { id: string; name: string; status: 'connected' | 'disconnected' | 'sample' | 'unconfigured' | 'unavailable'; account?: string; capabilities: string[]; }
export interface MailDraftItem { id: string; to: string[]; cc?: string[]; bcc?: string[]; subject: string; body: string; attachmentIds?: string[]; threadId?: string | null; status?: string; updatedAt?: string; createdAt?: string; }

export interface Workspace {
  mode: WorkspaceMode; profile: { name: string; email: string }; preferences?: Record<string, unknown>; mail: Mail[]; drafts: MailDraftItem[]; events: CalendarEvent[]; files: Artifact[]; browsers: BrowserSession[]; actions: ActionProposal[]; activity: ActivityEntry[]; connections: Connection[];
  runtime: { provider: 'sample' | 'model' | 'openbot'; configured: boolean; openbotConfigured: boolean; richThreads?: boolean; threads?: 'intelligence' | 'local' };
}
export type TaskStatus = 'queued' | 'running' | 'waiting_approval' | 'waiting_input' | 'scheduled' | 'paused' | 'succeeded' | 'failed' | 'cancelled';
export interface Evidence { id: string; kind: 'mail' | 'file' | 'web' | 'user'; title: string; excerpt: string; url?: string; }
export interface TaskStep { id: string; title: string; status: 'pending' | 'running' | 'succeeded' | 'failed' | 'waiting'; detail?: string; }
export interface AgentTask {
  id: string; title: string; prompt: string; kind: 'agent' | 'document' | 'monitor' | 'finance' | 'plan'; status: TaskStatus; goalId?: string; milestoneId?: string;
  plan: TaskStep[]; evidence: Evidence[]; input: Record<string, unknown>; state: Record<string, unknown>; createdAt: string; updatedAt: string; nextRunAt?: string;
  actionId?: string | null; result?: string; error?: string | null; question?: string; suggestions?: string[]; artifactIds: string[];
}
export interface RunEvent { id: string; taskId: string; date: string; kind: 'plan' | 'step' | 'observation' | 'approval' | 'result' | 'error' | 'status'; title: string; detail: string; }
export interface Goal { id: string; title: string; description: string; category: string; status: 'active' | 'paused' | 'completed'; milestones: { id: string; title: string; done: boolean }[]; createdAt: string; }
export interface Monitor { id: string; taskId: string; title: string; url: string; condition: 'change' | 'contains' | 'price_below'; value: string; intervalMinutes: number; status: 'active' | 'paused' | 'stopped'; nextCheckAt: string; lastCheckedAt?: string; lastValue?: string; checks: number; error?: string; }
export interface Idea { id: string; title: string; reason: string; evidence: Evidence[]; prompt: string; kind: AgentTask['kind']; input: Record<string, unknown>; status: 'new' | 'dismissed' | 'accepted'; taskId?: string; createdAt: string; }
export interface AgentMemory { id: string; text: string; source: string; createdAt: string; }
export interface AgentArtifact { id: string; taskId: string; kind: 'plan' | 'comparison' | 'finance' | 'report'; title: string; summary: string; data: Record<string, unknown>; createdAt: string; }
export interface AgentNotification { id: string; taskId?: string; title: string; body: string; createdAt: string; read: boolean; }
export interface AgentIdentity { name: string; tone: 'warm' | 'concise' | 'thoughtful'; avatar?: string; pov?: string; showChatUpdates?: boolean; }
export interface AgentWorkspace { tasks: AgentTask[]; goals: Goal[]; monitors: Monitor[]; ideas: Idea[]; memories: AgentMemory[]; artifacts: AgentArtifact[]; notifications: AgentNotification[]; identity: AgentIdentity; worker: { running: boolean; lastTickAt?: string }; }
export interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string; cards?: ChatCard[]; }
export type UiCard =
  | { kind: 'text'; text: string }
  | { kind: 'choice'; title: string; options: { id: string; label: string; description?: string }[]; selectedId?: string }
  | { kind: 'form'; title: string; submitLabel?: string; fields: { name: string; label: string; type?: 'text' | 'email' | 'number' | 'textarea'; placeholder?: string; required?: boolean }[]; values?: Record<string,string> }
  | { kind: 'buttons'; title?: string; buttons: { id: string; label: string; variant?: 'primary' | 'secondary' | 'danger'; prompt?: string; openSection?: Section }[] }
  | { kind: 'table'; title?: string; columns: string[]; rows: (string|number|boolean|null)[][] }
  | { kind: 'chart'; title?: string; chartType?: 'bar' | 'line'; labels: string[]; values: number[] }
  | { kind: 'progress'; title: string; value: number; max?: number; status?: string; detail?: string }
  | { kind: 'task'; taskId?: string; title?: string; status?: string; detail?: string }
  | { kind: 'approval'; actionId?: string; title: string; detail?: string; status?: 'awaiting_review' | 'approved' | 'denied' | 'executed' }
  | { kind: 'browser'; browserId?: string; title?: string; url?: string; mode?: ComputeMode }
  | { kind: 'file'; fileId?: string; name?: string; url?: string; mimeType?: string };

export type ChatCard =
  | { type: 'task'; taskId: string }
  | { type: 'browser'; browserId: string }
  | { type: 'file'; fileId: string }
  | { type: 'artifact'; artifactId: string }
  | { type: 'choices'; panel: ChoicePanel }
  | { type: 'review'; actionId: string }
  | { type: 'ui'; card: UiCard; id?: string };
export interface ChoiceOption { id: string; label: string; details: string[]; sources: { title: string; url: string }[]; }
export interface ChoicePanel { id: string; title: string; mode: 'sample' | 'live'; type: 'clarification' | 'comparison'; options: ChoiceOption[]; selectedId?: string; preferredId?: string; }
export interface Thread { id: string; name: string; archived?: boolean; main?: boolean; messages: ChatMessage[]; updatedAt: string; }
export interface EmailDraft { id?: string; to: string[]; cc?: string[]; bcc?: string[]; subject: string; body: string; attachmentIds?: string[]; threadId?: string; replyToMessageId?: string; }
export type Detail =
  | { type: 'mail'; mail: Mail }
  | { type: 'email'; draft?: Partial<{ to: string[]; cc: string[]; bcc: string[]; subject: string; body: string; attachmentIds: string[]; threadId?: string; replyToMessageId?: string; id?: string }> }
  | { type: 'event'; event?: CalendarEvent; draft?: Partial<CalendarEvent>; neighbors?: CalendarEvent[] }
  | { type: 'file'; file: Artifact }
  | { type: 'browser'; browser: BrowserSession }
  | { type: 'review'; action: ActionProposal }
  | { type: 'task'; taskId: string }
  | { type: 'delegate'; goalId?: string; milestoneId?: string }
  | { type: 'notifications' }
  | { type: 'computer' };

