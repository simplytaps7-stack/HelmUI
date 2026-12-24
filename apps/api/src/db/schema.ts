import { relations, sql } from "drizzle-orm";
import { bigint, boolean, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar, index } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: varchar("id", { length: 64 }).primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userPreferences = pgTable("user_preferences", {
  userId: varchar("user_id", { length: 64 }).primaryKey().references(() => users.id, { onDelete: "cascade" }),
  theme: varchar("theme", { length: 32 }).notNull().default("paper"),
  autoWorkflowRecording: boolean("auto_workflow_recording").notNull().default(false),
  workspaceRole: varchar("workspace_role", { length: 32 }).notNull().default("agent"),
  leadAutomationPaused: boolean("lead_automation_paused").notNull().default(false),
  leadSettings: jsonb("lead_settings").$type<Record<string, unknown>>().notNull().default({}),
  // M32: { performanceReset?: boolean, lastPerformanceResetAt?: string, lastResetAt?: string, lastResetScope?: string }
  maintenance: jsonb("maintenance").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentIdentities = pgTable("agent_identities", {
  userId: varchar("user_id", { length: 64 }).primaryKey().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull().default("Helm"),
  tone: varchar("tone", { length: 32 }).notNull().default("warm"),
  avatar: text("avatar").notNull().default("sky"),
  pov: text("pov").notNull().default(""),
  showChatUpdates: boolean("show_chat_updates").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const threads = pgTable("threads", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  archived: boolean("archived").notNull().default(false),
  isMain: boolean("is_main").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userMainIdx: uniqueIndex("threads_user_main_idx").on(table.userId).where(sql`${table.isMain} = true`),
}));

export const notifications = pgTable("notifications", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  body: text("body").notNull().default(""),
  read: boolean("read").notNull().default(false),
  taskId: varchar("task_id", { length: 64 }),
  actionId: varchar("action_id", { length: 64 }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  pushedAt: timestamp("pushed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: varchar("p256dh", { length: 200 }).notNull(),
  auth: varchar("auth", { length: 100 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ userIdx: index("push_subscriptions_user_idx").on(table.userId) }));

export const threadMessages = pgTable("thread_messages", {
  id: varchar("id", { length: 64 }).primaryKey(),
  threadId: varchar("thread_id", { length: 64 }).notNull().references(() => threads.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 32 }).notNull(),
  text: text("text").notNull().default(""),
  cards: jsonb("cards").$type<unknown[]>().notNull().default([]),
  toolTrace: jsonb("tool_trace").$type<unknown[]>().notNull().default([]),
  runId: varchar("run_id", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  threadCreatedIdx: index("thread_messages_thread_created_idx").on(table.threadId, table.createdAt),
  userThreadIdx: index("thread_messages_user_thread_idx").on(table.userId, table.threadId),
}));

export const chatRuns = pgTable("chat_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  threadId: varchar("thread_id", { length: 64 }).notNull().references(() => threads.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  model: varchar("model", { length: 200 }),
  provider: varchar("provider", { length: 64 }),
  promptMessageId: varchar("prompt_message_id", { length: 64 }),
  assistantMessageId: varchar("assistant_message_id", { length: 64 }),
  error: jsonb("error").$type<Record<string, unknown> | null>(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStatusIdx: index("chat_runs_user_status_idx").on(table.userId, table.status),
  threadCreatedIdx: index("chat_runs_thread_created_idx").on(table.threadId, table.createdAt),
}));

export const messageAttachments = pgTable("message_attachments", {
  id: varchar("id", { length: 64 }).primaryKey(),
  threadId: varchar("thread_id", { length: 64 }).notNull().references(() => threads.id, { onDelete: "cascade" }),
  messageId: varchar("message_id", { length: 64 }).references(() => threadMessages.id, { onDelete: "set null" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  fileId: varchar("file_id", { length: 64 }),
  artifactId: varchar("artifact_id", { length: 64 }),
  name: varchar("name", { length: 500 }).notNull(),
  mimeType: varchar("mime_type", { length: 200 }).notNull().default("application/octet-stream"),
  size: varchar("size", { length: 32 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  threadIdx: index("message_attachments_thread_idx").on(table.threadId, table.createdAt),
  messageIdx: index("message_attachments_message_idx").on(table.messageId),
}));

export const computerSessions = pgTable("computer_sessions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: varchar("thread_id", { length: 64 }).references(() => threads.id, { onDelete: "set null" }),
  status: varchar("status", { length: 32 }).notNull().default("idle"),
  title: varchar("title", { length: 300 }).notNull().default("Computer session"),
  url: text("url").notNull().default(""),
  controlState: varchar("control_state", { length: 32 }).notNull().default("agent"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("computer_sessions_user_updated_idx").on(table.userId, table.updatedAt),
}));

export const choiceSelections = pgTable("choice_selections", {
  id: varchar("id", { length: 64 }).primaryKey(),
  threadId: varchar("thread_id", { length: 64 }).notNull().references(() => threads.id, { onDelete: "cascade" }),
  messageId: varchar("message_id", { length: 64 }).notNull().references(() => threadMessages.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  panelId: varchar("panel_id", { length: 64 }).notNull(),
  optionId: varchar("option_id", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  uniqueSelection: uniqueIndex("choice_selections_message_panel_user_idx").on(table.messageId, table.panelId, table.userId),
}));

export const actions = pgTable("actions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  kind: varchar("kind", { length: 64 }).notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  status: varchar("status", { length: 32 }).notNull().default("awaiting_review"),
  hash: varchar("hash", { length: 128 }).notNull(),
  account: varchar("account", { length: 320 }),
  result: text("result"),
  error: text("error"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStatusIdx: index("actions_user_status_idx").on(table.userId, table.status),
  userCreatedIdx: index("actions_user_created_idx").on(table.userId, table.createdAt),
}));

export const actionAudits = pgTable("action_audits", {
  id: varchar("id", { length: 64 }).primaryKey(),
  actionId: varchar("action_id", { length: 64 }).notNull().references(() => actions.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  event: varchar("event", { length: 64 }).notNull(),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  requestHash: varchar("request_hash", { length: 128 }),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  actionCreatedIdx: index("action_audits_action_created_idx").on(table.actionId, table.createdAt),
  idempotencyIdx: uniqueIndex("action_audits_action_idempotency_idx").on(table.actionId, table.idempotencyKey).where(sql`${table.idempotencyKey} is not null`),
}));

export const activityEntries = pgTable("activity_entries", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  detail: text("detail").notNull().default(""),
  status: varchar("status", { length: 64 }).notNull().default("info"),
  actionId: varchar("action_id", { length: 64 }).references(() => actions.id, { onDelete: "set null" }),
  taskId: varchar("task_id", { length: 64 }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("activity_entries_user_created_idx").on(table.userId, table.createdAt),
}));

export const tasks = pgTable("tasks", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  prompt: text("prompt").notNull(),
  kind: varchar("kind", { length: 32 }).notNull().default("agent"),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  goalId: varchar("goal_id", { length: 64 }),
  milestoneId: varchar("milestone_id", { length: 64 }),
  plan: jsonb("plan").$type<unknown[]>().notNull().default([]),
  evidence: jsonb("evidence").$type<unknown[]>().notNull().default([]),
  input: jsonb("input").$type<Record<string, unknown>>().notNull().default({}),
  state: jsonb("state").$type<Record<string, unknown>>().notNull().default({}),
  actionId: varchar("action_id", { length: 64 }),
  result: text("result"),
  error: text("error"),
  question: text("question"),
  suggestions: jsonb("suggestions").$type<string[]>().notNull().default([]),
  artifactIds: jsonb("artifact_ids").$type<string[]>().notNull().default([]),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStatusIdx: index("tasks_user_status_idx").on(table.userId, table.status),
  userUpdatedIdx: index("tasks_user_updated_idx").on(table.userId, table.updatedAt),
}));

export const taskEvents = pgTable("task_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  taskId: varchar("task_id", { length: 64 }).notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 32 }).notNull(),
  title: varchar("title", { length: 500 }).notNull(),
  detail: text("detail").notNull().default(""),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  taskCreatedIdx: index("task_events_task_created_idx").on(table.taskId, table.createdAt),
  userCreatedIdx: index("task_events_user_created_idx").on(table.userId, table.createdAt),
}));

export const authAccounts = pgTable("auth_accounts", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 32 }).notNull(), // google
  providerAccountId: varchar("provider_account_id", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }),
  emailVerified: boolean("email_verified").notNull().default(false),
  displayName: varchar("display_name", { length: 200 }),
  avatarUrl: text("avatar_url"),
  scope: text("scope"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  rawProfile: jsonb("raw_profile").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  providerAccountIdx: uniqueIndex("auth_accounts_provider_account_idx").on(table.provider, table.providerAccountId),
  userProviderIdx: index("auth_accounts_user_provider_idx").on(table.userId, table.provider),
}));

export const oauthStates = pgTable("oauth_states", {
  id: varchar("id", { length: 64 }).primaryKey(),
  provider: varchar("provider", { length: 32 }).notNull(),
  state: varchar("state", { length: 128 }).notNull().unique(),
  nonce: varchar("nonce", { length: 128 }),
  codeVerifier: varchar("code_verifier", { length: 128 }),
  redirectTo: text("redirect_to"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  expiresIdx: index("oauth_states_expires_idx").on(table.expiresAt),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  preferences: one(userPreferences, { fields: [users.id], references: [userPreferences.userId] }),
  identity: one(agentIdentities, { fields: [users.id], references: [agentIdentities.userId] }),
  sessions: many(sessions),
  authAccounts: many(authAccounts),
  threads: many(threads),
  notifications: many(notifications),
  messages: many(threadMessages),
  chatRuns: many(chatRuns),
  attachments: many(messageAttachments),
  computerSessions: many(computerSessions),
  choiceSelections: many(choiceSelections),
  actions: many(actions),
  actionAudits: many(actionAudits),
  activityEntries: many(activityEntries),
  tasks: many(tasks),
  taskEvents: many(taskEvents),
  browserSessions: many(browserSessions),
  browserSessionEvents: many(browserSessionEvents),
  connections: many(connections),
  connectionAuthStates: many(connectionAuthStates),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const threadsRelations = relations(threads, ({ one, many }) => ({
  user: one(users, { fields: [threads.userId], references: [users.id] }),
  messages: many(threadMessages),
  runs: many(chatRuns),
  attachments: many(messageAttachments),
  computerSessions: many(computerSessions),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));

export const threadMessagesRelations = relations(threadMessages, ({ one, many }) => ({
  thread: one(threads, { fields: [threadMessages.threadId], references: [threads.id] }),
  user: one(users, { fields: [threadMessages.userId], references: [users.id] }),
  attachments: many(messageAttachments),
  choiceSelections: many(choiceSelections),
}));

export const chatRunsRelations = relations(chatRuns, ({ one }) => ({
  thread: one(threads, { fields: [chatRuns.threadId], references: [threads.id] }),
  user: one(users, { fields: [chatRuns.userId], references: [users.id] }),
}));

export const messageAttachmentsRelations = relations(messageAttachments, ({ one }) => ({
  thread: one(threads, { fields: [messageAttachments.threadId], references: [threads.id] }),
  message: one(threadMessages, { fields: [messageAttachments.messageId], references: [threadMessages.id] }),
  user: one(users, { fields: [messageAttachments.userId], references: [users.id] }),
}));

export const computerSessionsRelations = relations(computerSessions, ({ one }) => ({
  user: one(users, { fields: [computerSessions.userId], references: [users.id] }),
  thread: one(threads, { fields: [computerSessions.threadId], references: [threads.id] }),
}));

export const choiceSelectionsRelations = relations(choiceSelections, ({ one }) => ({
  thread: one(threads, { fields: [choiceSelections.threadId], references: [threads.id] }),
  message: one(threadMessages, { fields: [choiceSelections.messageId], references: [threadMessages.id] }),
  user: one(users, { fields: [choiceSelections.userId], references: [users.id] }),
}));

export const actionsRelations = relations(actions, ({ one, many }) => ({
  user: one(users, { fields: [actions.userId], references: [users.id] }),
  audits: many(actionAudits),
  activityEntries: many(activityEntries),
}));

export const actionAuditsRelations = relations(actionAudits, ({ one }) => ({
  action: one(actions, { fields: [actionAudits.actionId], references: [actions.id] }),
  user: one(users, { fields: [actionAudits.userId], references: [users.id] }),
}));

export const activityEntriesRelations = relations(activityEntries, ({ one }) => ({
  user: one(users, { fields: [activityEntries.userId], references: [users.id] }),
  action: one(actions, { fields: [activityEntries.actionId], references: [actions.id] }),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  user: one(users, { fields: [tasks.userId], references: [users.id] }),
  events: many(taskEvents),
}));

export const browserSessions = pgTable("browser_sessions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: varchar("thread_id", { length: 64 }).references(() => threads.id, { onDelete: "set null" }),
  mode: varchar("mode", { length: 16 }).notNull(), // browser | desktop
  provider: varchar("provider", { length: 64 }).notNull(), // playwright-worker | kde-desktop
  status: varchar("status", { length: 32 }).notNull().default("starting"),
  controlState: varchar("control_state", { length: 32 }).notNull().default("agent"),
  title: varchar("title", { length: 300 }).notNull().default(""),
  url: text("url").notNull().default(""),
  screenshotArtifactId: varchar("screenshot_artifact_id", { length: 64 }),
  lastError: jsonb("last_error").$type<{ code: string; message: string; retryable: boolean } | null>(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (table) => ({
  userUpdatedIdx: index("browser_sessions_user_updated_idx").on(table.userId, table.updatedAt),
  userThreadModeIdx: index("browser_sessions_user_thread_mode_idx").on(table.userId, table.threadId, table.mode),
  userStatusIdx: index("browser_sessions_user_status_idx").on(table.userId, table.status),
}));

export const browserSessionEvents = pgTable("browser_session_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  sessionId: varchar("session_id", { length: 64 }).notNull().references(() => browserSessions.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 32 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  detail: text("detail").notNull().default(""),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  sessionCreatedIdx: index("browser_session_events_session_created_idx").on(table.sessionId, table.createdAt),
  userCreatedIdx: index("browser_session_events_user_created_idx").on(table.userId, table.createdAt),
}));

export const connections = pgTable("connections", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 64 }).notNull(),
  displayName: varchar("display_name", { length: 200 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("not_connected"),
  externalAccountId: varchar("external_account_id", { length: 128 }),
  accountLabel: varchar("account_label", { length: 320 }),
  scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
  capabilities: jsonb("capabilities").$type<string[]>().notNull().default([]),
  health: jsonb("health").$type<Record<string, unknown>>().notNull().default({}),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastError: text("last_error"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userProviderIdx: uniqueIndex("connections_user_provider_idx").on(table.userId, table.provider),
  userUpdatedIdx: index("connections_user_updated_idx").on(table.userId, table.updatedAt),
}));


export const mailDrafts = pgTable("mail_drafts", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: varchar("thread_id", { length: 64 }),
  toJson: jsonb("to_json").$type<string[]>().notNull().default([]),
  ccJson: jsonb("cc_json").$type<string[]>().notNull().default([]),
  bccJson: jsonb("bcc_json").$type<string[]>().notNull().default([]),
  subject: text("subject").notNull().default(""),
  body: text("body").notNull().default(""),
  attachmentIds: jsonb("attachment_ids").$type<string[]>().notNull().default([]),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  provider: varchar("provider", { length: 32 }).notNull().default("gmail"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("mail_drafts_user_updated_idx").on(table.userId, table.updatedAt),
}));

export const mailMessages = pgTable("mail_messages", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 32 }).notNull().default("gmail"),
  providerMessageId: varchar("provider_message_id", { length: 255 }),
  threadId: varchar("thread_id", { length: 255 }),
  fromEmail: text("from_email").notNull().default(""),
  fromName: text("from_name").notNull().default(""),
  toJson: jsonb("to_json").$type<string[]>().notNull().default([]),
  subject: text("subject").notNull().default(""),
  snippet: text("snippet").notNull().default(""),
  bodyText: text("body_text").notNull().default(""),
  bodyHtml: text("body_html").notNull().default(""),
  label: varchar("label", { length: 64 }).notNull().default("inbox"),
  unread: boolean("unread").notNull().default(false),
  hasAttachments: boolean("has_attachments").notNull().default(false),
  attachments: jsonb("attachments").$type<unknown[]>().notNull().default([]),
  raw: jsonb("raw").$type<Record<string, unknown>>().notNull().default({}),
  receivedAt: timestamp("received_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userReceivedIdx: index("mail_messages_user_received_idx").on(table.userId, table.receivedAt),
  userLabelIdx: index("mail_messages_user_label_idx").on(table.userId, table.label),
}));

export const calendarEventsCache = pgTable("calendar_events_cache", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 32 }).notNull().default("google-calendar"),
  providerEventId: varchar("provider_event_id", { length: 255 }),
  calendarId: varchar("calendar_id", { length: 255 }).notNull().default("primary"),
  title: text("title").notNull().default(""),
  description: text("description").notNull().default(""),
  location: text("location").notNull().default(""),
  startAt: timestamp("start_at", { withTimezone: true }),
  endAt: timestamp("end_at", { withTimezone: true }),
  allDay: boolean("all_day").notNull().default(false),
  timezone: varchar("timezone", { length: 128 }).notNull().default("UTC"),
  attendees: jsonb("attendees").$type<string[]>().notNull().default([]),
  raw: jsonb("raw").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStartIdx: index("calendar_events_user_start_idx").on(table.userId, table.startAt),
}));

export const files = pgTable("files", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 500 }).notNull(),
  mimeType: varchar("mime_type", { length: 200 }).notNull().default("application/octet-stream"),
  sizeBytes: integer("size_bytes").notNull().default(0),
  storageKey: text("storage_key").notNull(),
  source: varchar("source", { length: 64 }).notNull().default("upload"),
  status: varchar("status", { length: 32 }).notNull().default("ready"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("files_user_created_idx").on(table.userId, table.createdAt),
  userSourceIdx: index("files_user_source_idx").on(table.userId, table.source),
}));

export const fileDerivatives = pgTable("file_derivatives", {
  id: varchar("id", { length: 64 }).primaryKey(),
  fileId: varchar("file_id", { length: 64 }).notNull().references(() => files.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 32 }).notNull(),
  version: integer("version").notNull().default(1),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  storageKey: text("storage_key"),
  mimeType: varchar("mime_type", { length: 200 }).notNull().default("text/markdown"),
  charCount: integer("char_count").notNull().default(0),
  pageCount: integer("page_count").notNull().default(0),
  extractorVersion: varchar("extractor_version", { length: 64 }),
  error: text("error"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  fileKindVersionUq: uniqueIndex("file_derivatives_file_kind_version_idx").on(table.fileId, table.kind, table.version),
  userFileIdx: index("file_derivatives_user_file_idx").on(table.userId, table.fileId, table.createdAt),
  statusIdx: index("file_derivatives_status_idx").on(table.status, table.updatedAt),
}));

export const documentOcrJobs = pgTable("document_ocr_jobs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  fileId: varchar("file_id", { length: 64 }).notNull().references(() => files.id, { onDelete: "cascade" }),
  derivativeId: varchar("derivative_id", { length: 64 }).references(() => fileDerivatives.id, { onDelete: "set null" }),
  localJobId: varchar("local_job_id", { length: 64 }),
  ocrSubmissionId: varchar("ocr_submission_id", { length: 128 }).notNull(),
  remoteJobId: varchar("remote_job_id", { length: 128 }),
  status: varchar("status", { length: 48 }).notNull().default("ocr_pending_submit"),
  sourceHash: varchar("source_hash", { length: 128 }).notNull(),
  pageRange: jsonb("page_range").$type<Record<string, unknown>>().notNull().default({ mode: "all" }),
  modelName: varchar("model_name", { length: 128 }).notNull().default("PaddleOCR-VL"),
  modelVersion: varchar("model_version", { length: 64 }).notNull().default("1.8"),
  pipelineVersion: varchar("pipeline_version", { length: 128 }).notNull().default("paddlex-vl-1.8-default"),
  optionsHash: varchar("options_hash", { length: 128 }).notNull(),
  ocrResultHash: varchar("ocr_result_hash", { length: 128 }),
  markdownRenderKey: varchar("markdown_render_key", { length: 256 }),
  artifactExpiresAt: timestamp("artifact_expires_at", { withTimezone: true }),
  lastReconcileAt: timestamp("last_reconcile_at", { withTimezone: true }),
  attemptCount: integer("attempt_count").notNull().default(0),
  lastErrorCode: varchar("last_error_code", { length: 128 }),
  lastErrorMessage: text("last_error_message"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  submissionUq: uniqueIndex("document_ocr_jobs_submission_idx").on(table.ocrSubmissionId),
  userFileIdx: index("document_ocr_jobs_user_file_idx").on(table.userId, table.fileId, table.createdAt),
  localJobIdx: index("document_ocr_jobs_local_job_idx").on(table.localJobId),
  statusIdx: index("document_ocr_jobs_status_idx").on(table.status, table.updatedAt),
}));

export const ideas = pgTable("ideas", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  reason: text("reason").notNull().default(""),
  prompt: text("prompt").notNull().default(""),
  kind: varchar("kind", { length: 32 }).notNull().default("agent"),
  input: jsonb("input").$type<Record<string, unknown>>().notNull().default({}),
  evidence: jsonb("evidence").$type<Array<Record<string, unknown>>>().notNull().default([]),
  status: varchar("status", { length: 32 }).notNull().default("new"),
  taskId: varchar("task_id", { length: 64 }),
  dismissedReason: text("dismissed_reason"),
  sourceKey: varchar("source_key", { length: 200 }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStatusCreatedIdx: index("ideas_user_status_created_idx").on(table.userId, table.status, table.createdAt),
  userSourceKeyIdx: uniqueIndex("ideas_user_source_key_idx").on(table.userId, table.sourceKey),
}));

export const goals = pgTable("goals", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  description: text("description").notNull().default(""),
  category: varchar("category", { length: 120 }).notNull().default("Personal"),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userStatusIdx: index("goals_user_status_idx").on(table.userId, table.status),
  userCreatedIdx: index("goals_user_created_idx").on(table.userId, table.createdAt),
}));

export const goalMilestones = pgTable("goal_milestones", {
  id: varchar("id", { length: 64 }).primaryKey(),
  goalId: varchar("goal_id", { length: 64 }).notNull().references(() => goals.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull(),
  done: boolean("done").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  goalIdx: index("goal_milestones_goal_idx").on(table.goalId),
  userIdx: index("goal_milestones_user_idx").on(table.userId),
}));

export const connectionAuthStates = pgTable("connection_auth_states", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 64 }).notNull(),
  state: varchar("state", { length: 128 }).notNull().unique(),
  connectionId: varchar("connection_id", { length: 64 }).references(() => connections.id, { onDelete: "cascade" }),
  redirectTo: text("redirect_to"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userProviderIdx: index("connection_auth_states_user_provider_idx").on(table.userId, table.provider),
  expiresIdx: index("connection_auth_states_expires_idx").on(table.expiresAt),
}));

export const agentToolRuns = pgTable("agent_tool_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  toolName: varchar("tool_name", { length: 120 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("completed"),
  risk: varchar("risk", { length: 16 }).notNull().default("low"),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  actionId: varchar("action_id", { length: 64 }).references(() => actions.id, { onDelete: "set null" }),
  inputJson: jsonb("input_json").$type<Record<string, unknown>>().notNull().default({}),
  outputJson: jsonb("output_json").$type<Record<string, unknown>>().notNull().default({}),
  error: text("error"),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  requestHash: varchar("request_hash", { length: 128 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("agent_tool_runs_user_created_idx").on(table.userId, table.createdAt),
  userToolIdx: index("agent_tool_runs_user_tool_idx").on(table.userId, table.toolName),
}));

export const chatRunEvents = pgTable("chat_run_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  runId: varchar("run_id", { length: 64 }).notNull().references(() => chatRuns.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  event: varchar("event", { length: 120 }).notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runSeqIdx: index("chat_run_events_run_seq_idx").on(table.runId, table.seq),
}));

export const jobs = pgTable("jobs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 120 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  result: jsonb("result").$type<Record<string, unknown> | null>(),
  error: text("error"),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  lockedBy: varchar("locked_by", { length: 120 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (table) => ({
  statusRunAfterIdx: index("jobs_status_run_after_idx").on(table.status, table.runAfter),
  userCreatedIdx: index("jobs_user_created_idx").on(table.userId, table.createdAt),
}));

export const playbooks = pgTable("playbooks", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 240 }).notNull(),
  description: text("description").notNull().default(""),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  latestVersion: integer("latest_version").notNull().default(0),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("playbooks_user_updated_idx").on(table.userId, table.updatedAt),
}));

export const playbookVersions = pgTable("playbook_versions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  playbookId: varchar("playbook_id", { length: 64 }).notNull().references(() => playbooks.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  name: varchar("name", { length: 240 }).notNull(),
  description: text("description").notNull().default(""),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  steps: jsonb("steps").$type<Record<string, unknown>[]>().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  playbookVersionIdx: uniqueIndex("playbook_versions_playbook_version_idx").on(table.playbookId, table.version),
  userPlaybookIdx: index("playbook_versions_user_playbook_idx").on(table.userId, table.playbookId),
}));

export const workflowRuns = pgTable("workflow_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  playbookId: varchar("playbook_id", { length: 64 }).notNull().references(() => playbooks.id, { onDelete: "cascade" }),
  playbookVersion: integer("playbook_version").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  trigger: varchar("trigger", { length: 32 }).notNull().default("manual"),
  input: jsonb("input").$type<Record<string, unknown>>().notNull().default({}),
  stepStates: jsonb("step_states").$type<Record<string, unknown>[]>().notNull().default([]),
  currentStepId: varchar("current_step_id", { length: 64 }),
  result: jsonb("result").$type<Record<string, unknown> | null>(),
  error: text("error"),
  requestedBy: varchar("requested_by", { length: 64 }),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("workflow_runs_user_created_idx").on(table.userId, table.createdAt),
  playbookIdx: index("workflow_runs_playbook_idx").on(table.playbookId, table.createdAt),
  statusIdx: index("workflow_runs_status_idx").on(table.status, table.updatedAt),
}));

export const workflowRunEvents = pgTable("workflow_run_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  runId: varchar("run_id", { length: 64 }).notNull().references(() => workflowRuns.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  event: varchar("event", { length: 120 }).notNull(),
  stepId: varchar("step_id", { length: 64 }),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runSeqIdx: index("workflow_run_events_run_seq_idx").on(table.runId, table.seq),
}));

export const workflowStepRuns = pgTable("workflow_step_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  runId: varchar("run_id", { length: 64 }).notNull().references(() => workflowRuns.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  stepId: varchar("step_id", { length: 64 }).notNull(),
  stepIndex: integer("step_index").notNull().default(0),
  kind: varchar("kind", { length: 40 }).notNull(),
  title: text("title").notNull().default(""),
  status: varchar("status", { length: 32 }).notNull().default("pending"),
  attempt: integer("attempt").notNull().default(0),
  input: jsonb("input").$type<Record<string, unknown>>().notNull().default({}),
  tool: varchar("tool", { length: 120 }),
  action: varchar("action", { length: 120 }),
  output: jsonb("output").$type<Record<string, unknown> | null>(),
  error: text("error"),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  actionId: varchar("action_id", { length: 64 }),
  evidence: jsonb("evidence").$type<Record<string, unknown>[]>().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runStepIdx: uniqueIndex("workflow_step_runs_run_step_idx").on(table.runId, table.stepId),
  runIdx: index("workflow_step_runs_run_idx").on(table.runId, table.stepIndex),
  userRunIdx: index("workflow_step_runs_user_run_idx").on(table.userId, table.runId),
  statusIdx: index("workflow_step_runs_status_idx").on(table.status, table.updatedAt),
}));

export const taskEventsRelations = relations(taskEvents, ({ one }) => ({
  task: one(tasks, { fields: [taskEvents.taskId], references: [tasks.id] }),
  user: one(users, { fields: [taskEvents.userId], references: [users.id] }),
}));

export const authAccountsRelations = relations(authAccounts, ({ one }) => ({
  user: one(users, { fields: [authAccounts.userId], references: [users.id] }),
}));


export const browserSessionsRelations = relations(browserSessions, ({ one, many }) => ({
  user: one(users, { fields: [browserSessions.userId], references: [users.id] }),
  thread: one(threads, { fields: [browserSessions.threadId], references: [threads.id] }),
  events: many(browserSessionEvents),
}));

export const browserSessionEventsRelations = relations(browserSessionEvents, ({ one }) => ({
  session: one(browserSessions, { fields: [browserSessionEvents.sessionId], references: [browserSessions.id] }),
  user: one(users, { fields: [browserSessionEvents.userId], references: [users.id] }),
}));

export const connectionsRelations = relations(connections, ({ one, many }) => ({
  user: one(users, { fields: [connections.userId], references: [users.id] }),
  authStates: many(connectionAuthStates),
}));

export const connectionAuthStatesRelations = relations(connectionAuthStates, ({ one }) => ({
  user: one(users, { fields: [connectionAuthStates.userId], references: [users.id] }),
  connection: one(connections, { fields: [connectionAuthStates.connectionId], references: [connections.id] }),
}));

export const workflowRecordings = pgTable("workflow_recordings", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sessionId: varchar("session_id", { length: 64 }).references(() => browserSessions.id, { onDelete: "set null" }),
  sessionMode: varchar("session_mode", { length: 32 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("recording"),
  name: varchar("name", { length: 240 }).notNull(),
  source: jsonb("source").$type<Record<string, unknown>>().notNull().default({}),
  events: jsonb("events").$type<Record<string, unknown>[]>().notNull().default([]),
  evidence: jsonb("evidence").$type<Record<string, unknown>[]>().notNull().default([]),
  draftPlaybookId: varchar("draft_playbook_id", { length: 64 }).references(() => playbooks.id, { onDelete: "set null" }),
  draftVersion: integer("draft_version"),
  error: text("error"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  stoppedAt: timestamp("stopped_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("workflow_recordings_user_created_idx").on(table.userId, table.createdAt),
  sessionIdx: index("workflow_recordings_session_idx").on(table.sessionId),
  statusIdx: index("workflow_recordings_status_idx").on(table.status, table.updatedAt),
}));
export const skillScans = pgTable("skill_scans", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  sourceRef: text("source_ref").notNull(),
  skillName: varchar("skill_name", { length: 120 }).notNull(),
  version: varchar("version", { length: 64 }),
  hash: varchar("hash", { length: 128 }).notNull(),
  scannerVersion: varchar("scanner_version", { length: 64 }).notNull(),
  decision: varchar("decision", { length: 32 }).notNull(),
  score: integer("score").notNull().default(0),
  findings: jsonb("findings").$type<Record<string, unknown>[]>().notNull().default([]),
  files: jsonb("files").$type<string[]>().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("skill_scans_user_created_idx").on(table.userId, table.createdAt),
  userNameIdx: index("skill_scans_user_name_idx").on(table.userId, table.skillName),
  hashIdx: index("skill_scans_hash_idx").on(table.hash),
}));

export const skillInstallations = pgTable("skill_installations", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  skillName: varchar("skill_name", { length: 120 }).notNull(),
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  sourceRef: text("source_ref").notNull(),
  version: varchar("version", { length: 64 }),
  hash: varchar("hash", { length: 128 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("disabled"),
  decision: varchar("decision", { length: 32 }).notNull(),
  enabled: boolean("enabled").notNull().default(false),
  approvedByUserId: varchar("approved_by_user_id", { length: 64 }).references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  latestScanId: varchar("latest_scan_id", { length: 64 }).references(() => skillScans.id, { onDelete: "set null" }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userNameIdx: uniqueIndex("skill_installations_user_name_idx").on(table.userId, table.skillName),
  userEnabledIdx: index("skill_installations_user_enabled_idx").on(table.userId, table.enabled),
  statusIdx: index("skill_installations_status_idx").on(table.status, table.updatedAt),
}));

export const agentRuns = pgTable("agent_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: varchar("thread_id", { length: 64 }).references(() => threads.id, { onDelete: "set null" }),
  objective: text("objective").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("queued"),
  mode: varchar("mode", { length: 32 }).notNull().default("autonomous"),
  source: varchar("source", { length: 32 }).notNull().default("manual"),
  currentCycle: integer("current_cycle").notNull().default(0),
  maxCycles: integer("max_cycles").notNull().default(8),
  maxToolCalls: integer("max_tool_calls").notNull().default(16),
  maxDurationMs: integer("max_duration_ms").notNull().default(120000),
  toolCalls: integer("tool_calls").notNull().default(0),
  lastError: text("last_error"),
  result: jsonb("result").$type<Record<string, unknown> | null>(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("agent_runs_user_created_idx").on(table.userId, table.createdAt),
  statusIdx: index("agent_runs_status_idx").on(table.status, table.updatedAt),
  userStatusIdx: index("agent_runs_user_status_idx").on(table.userId, table.status),
}));

export const agentRunCycles = pgTable("agent_run_cycles", {
  id: varchar("id", { length: 64 }).primaryKey(),
  runId: varchar("run_id", { length: 64 }).notNull().references(() => agentRuns.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  cycleNo: integer("cycle_no").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("running"),
  selectedTool: varchar("selected_tool", { length: 120 }),
  toolInput: jsonb("tool_input").$type<Record<string, unknown> | null>(),
  toolRunId: varchar("tool_run_id", { length: 64 }),
  observation: jsonb("observation").$type<Record<string, unknown> | null>(),
  error: text("error"),
  idempotencyKey: varchar("idempotency_key", { length: 200 }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runCycleIdx: uniqueIndex("agent_run_cycles_run_cycle_idx").on(table.runId, table.cycleNo),
  runIdx: index("agent_run_cycles_run_idx").on(table.runId, table.createdAt),
  userIdx: index("agent_run_cycles_user_idx").on(table.userId, table.createdAt),
}));

export const agentRunEvents = pgTable("agent_run_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  runId: varchar("run_id", { length: 64 }).notNull().references(() => agentRuns.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  cycleNo: integer("cycle_no"),
  event: varchar("event", { length: 64 }).notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runSeqIdx: uniqueIndex("agent_run_events_run_seq_idx").on(table.runId, table.seq),
  runIdx: index("agent_run_events_run_idx").on(table.runId, table.createdAt),
}));

export const procedureSkills = pgTable("procedure_skills", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 240 }).notNull(),
  description: text("description").notNull().default(""),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  activeVersion: integer("active_version"),
  latestVersion: integer("latest_version").notNull().default(0),
  sourceType: varchar("source_type", { length: 32 }).notNull().default("manual"),
  sourceId: varchar("source_id", { length: 64 }),
  provenance: jsonb("provenance").$type<Record<string, unknown>>().notNull().default({}),
  successCount: integer("success_count").notNull().default(0),
  failureCount: integer("failure_count").notNull().default(0),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("procedure_skills_user_updated_idx").on(table.userId, table.updatedAt),
  userStatusIdx: index("procedure_skills_user_status_idx").on(table.userId, table.status),
}));

export const procedureSkillVersions = pgTable("procedure_skill_versions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  skillId: varchar("skill_id", { length: 64 }).notNull().references(() => procedureSkills.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  description: text("description").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  inputs: jsonb("inputs").$type<Record<string, unknown>[]>().notNull().default([]),
  prerequisites: jsonb("prerequisites").$type<string[]>().notNull().default([]),
  toolRequirements: jsonb("tool_requirements").$type<string[]>().notNull().default([]),
  steps: jsonb("steps").$type<Record<string, unknown>[]>().notNull().default([]),
  validationReport: jsonb("validation_report").$type<Record<string, unknown> | null>(),
  testReport: jsonb("test_report").$type<Record<string, unknown> | null>(),
  provenance: jsonb("provenance").$type<Record<string, unknown>>().notNull().default({}),
  approvedByUserId: varchar("approved_by_user_id", { length: 64 }).references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  skillVersionIdx: uniqueIndex("procedure_skill_versions_skill_version_idx").on(table.skillId, table.version),
  userSkillIdx: index("procedure_skill_versions_user_skill_idx").on(table.userId, table.skillId),
}));

export const procedureSkillRuns = pgTable("procedure_skill_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  skillId: varchar("skill_id", { length: 64 }).notNull().references(() => procedureSkills.id, { onDelete: "cascade" }),
  skillVersion: integer("skill_version"),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceRunId: varchar("source_run_id", { length: 64 }),
  status: varchar("status", { length: 32 }).notNull(),
  note: text("note"),
  error: text("error"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  skillCreatedIdx: index("procedure_skill_runs_skill_created_idx").on(table.skillId, table.createdAt),
  userCreatedIdx: index("procedure_skill_runs_user_created_idx").on(table.userId, table.createdAt),
}));


export const reLeads = pgTable("re_leads", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  email: varchar("email", { length: 320 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  telegramChatId: varchar("telegram_chat_id", { length: 64 }).notNull().default(""),
  interest: varchar("interest", { length: 300 }).notNull().default(""),
  budget: varchar("budget", { length: 80 }).notNull().default(""),
  source: varchar("source", { length: 80 }).notNull().default("manual"),
  stage: varchar("stage", { length: 32 }).notNull().default("new"),
  notes: text("notes").notNull().default(""),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  assignedUserId: varchar("assigned_user_id", { length: 64 }).references(() => users.id, { onDelete: "set null" }),
  priority: varchar("priority", { length: 16 }).notNull().default("unscored"),
  contactState: varchar("contact_state", { length: 32 }).notNull().default("not_attempted"),
  consent: varchar("consent", { length: 16 }).notNull().default("unknown"),
  score: integer("score"),
  scoreReasons: jsonb("score_reasons").$type<string[]>().notNull().default([]),
  qualification: jsonb("qualification").$type<Record<string, unknown>>().notNull().default({}),
  nextAction: varchar("next_action", { length: 300 }).notNull().default(""),
  lostReason: varchar("lost_reason", { length: 300 }).notNull().default(""),
  slaDueAt: timestamp("sla_due_at", { withTimezone: true }),
  firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
  lastContactAt: timestamp("last_contact_at", { withTimezone: true }),
  cadence: jsonb("cadence").$type<{ step?: number; startedAt?: string; stoppedReason?: string; recycled?: number }>().notNull().default({}),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  assignedIdx: index("re_leads_assigned_idx").on(table.assignedUserId),
  userActivityIdx: index("re_leads_user_activity_idx").on(table.userId, table.lastActivityAt),
}));

// AI spend ledger: one row per model call (tokens + outcome) for per-turn/session/day caps.

export const reProperties = pgTable("re_properties", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  area: varchar("area", { length: 200 }).notNull().default(""),
  priceLabel: varchar("price_label", { length: 120 }).notNull().default(""),
  priceAed: bigint("price_aed", { mode: "number" }),
  status: varchar("status", { length: 40 }).notNull().default("available"),
  kind: varchar("kind", { length: 60 }).notNull().default("villa"),
  beds: integer("beds"),
  baths: integer("baths"),
  sqft: integer("sqft"),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("re_properties_user_updated_idx").on(table.userId, table.updatedAt),
}));

export const reDeals = pgTable("re_deals", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  clientName: varchar("client_name", { length: 200 }).notNull().default(""),
  propertyId: varchar("property_id", { length: 64 }).references(() => reProperties.id, { onDelete: "set null" }),
  leadId: varchar("lead_id", { length: 64 }).references(() => reLeads.id, { onDelete: "set null" }),
  stage: varchar("stage", { length: 40 }).notNull().default("qualified"),
  valueAed: bigint("value_aed", { mode: "number" }),
  commissionAed: bigint("commission_aed", { mode: "number" }),
  currency: varchar("currency", { length: 12 }).notNull().default("AED"),
  notes: text("notes").notNull().default(""),
  expectedCloseAt: timestamp("expected_close_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("re_deals_user_updated_idx").on(table.userId, table.updatedAt),
  stageIdx: index("re_deals_stage_idx").on(table.userId, table.stage),
}));

// One row per workflow case (listing, sale, tenancy, maintenance, campaign, ...): Docs/real estate/workflows_plan.md N1-N36.
// Preliminary product feedback from test users and judges; read by the owner with FEEDBACK_ADMIN_KEY.
export const feedback = pgTable("feedback", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).references(() => users.id, { onDelete: "set null" }),
  role: varchar("role", { length: 20 }).notNull().default(""),
  audience: varchar("audience", { length: 10 }).notNull().default("user"), // user | judge
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  kind: varchar("kind", { length: 20 }).notNull(),
  rating: integer("rating"),
  message: text("message").notNull(),
  page: varchar("page", { length: 60 }).notNull().default(""),
  mayPublish: boolean("may_publish").notNull().default(false),
  image: text("image"),
  imageType: varchar("image_type", { length: 30 }),
  status: varchar("status", { length: 20 }).notNull().default("new"),
  userAgent: varchar("user_agent", { length: 300 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ createdIdx: index("feedback_created_idx").on(t.createdAt), kindIdx: index("feedback_kind_idx").on(t.kind, t.status) }));

export const reRecords = pgTable("re_records", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 40 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  status: varchar("status", { length: 40 }).notNull().default("open"),
  leadId: varchar("lead_id", { length: 64 }).references(() => reLeads.id, { onDelete: "set null" }),
  propertyId: varchar("property_id", { length: 64 }).references(() => reProperties.id, { onDelete: "set null" }),
  dealId: varchar("deal_id", { length: 64 }).references(() => reDeals.id, { onDelete: "set null" }),
  data: jsonb("data").$type<Record<string, any>>().notNull().default({}),
  dueAt: timestamp("due_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userKindIdx: index("re_records_user_kind_idx").on(table.userId, table.kind, table.status),
  userDueIdx: index("re_records_user_due_idx").on(table.userId, table.dueAt),
}));

export const reTeamMembers = pgTable("re_team_members", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  role: varchar("role", { length: 120 }).notNull().default(""),
  email: varchar("email", { length: 320 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  status: varchar("status", { length: 32 }).$type<"active" | "inactive" | "invited">().notNull().default("active"),
  access: varchar("access", { length: 16 }).$type<"agent" | "manager">().notNull().default("agent"),
  focus: varchar("focus", { length: 300 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userUpdatedIdx: index("re_team_members_user_updated_idx").on(table.userId, table.updatedAt),
}));
export const aiUsage = pgTable("ai_usage", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: varchar("thread_id", { length: 64 }),
  purpose: varchar("purpose", { length: 64 }).notNull().default("chat"),
  model: varchar("model", { length: 200 }).notNull().default(""),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  totalTokens: integer("total_tokens").notNull().default(0),
  outcome: varchar("outcome", { length: 32 }).notNull().default("ok"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userCreatedIdx: index("ai_usage_user_created_idx").on(table.userId, table.createdAt),
  threadIdx: index("ai_usage_thread_idx").on(table.threadId),
}));

// ---- HelmUI Legal (Docs/lawer). Every row is owner-scoped by user_id; matter pages never leave their matter. ----
export const userCredentials = pgTable("user_credentials", {
  userId: varchar("user_id", { length: 64 }).primaryKey().references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalClients = pgTable("legal_clients", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 300 }).notNull().default(""),
  email: varchar("email", { length: 320 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  organisation: varchar("organisation", { length: 300 }).notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalMatters = pgTable("legal_matters", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull().default(""),
  matterType: varchar("matter_type", { length: 80 }).notNull().default("general"),
  jurisdiction: varchar("jurisdiction", { length: 160 }).notNull().default(""),
  court: varchar("court", { length: 240 }).notNull().default(""),
  caseNumber: varchar("case_number", { length: 160 }).notNull().default(""),
  stage: varchar("stage", { length: 120 }).notNull().default(""),
  status: varchar("status", { length: 24 }).notNull().default("active"),
  confidentiality: varchar("confidentiality", { length: 24 }).notNull().default("confidential"),
  parties: jsonb("parties").$type<any[]>().notNull().default([]),
  issues: jsonb("issues").$type<any[]>().notNull().default([]),
  summary: text("summary").notNull().default(""),
  assignedTo: varchar("assigned_to", { length: 200 }).notNull().default(""),
  openedOn: varchar("opened_on", { length: 10 }),
  closedOn: varchar("closed_on", { length: 10 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalMatterClients = pgTable("legal_matter_clients", {
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  clientId: varchar("client_id", { length: 64 }).notNull().references(() => legalClients.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 80 }).notNull().default("client"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ pk: primaryKey({ columns: [t.matterId, t.clientId] }) }));
export const legalMatterMembers = pgTable("legal_matter_members", {
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 24 }).notNull().default("owner"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ pk: primaryKey({ columns: [t.matterId, t.userId] }) }));
export const legalDocuments = pgTable("legal_documents", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  fileId: varchar("file_id", { length: 64 }).notNull().references(() => files.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 500 }).notNull().default(""),
  documentType: varchar("document_type", { length: 60 }).notNull().default("other"),
  documentDate: varchar("document_date", { length: 10 }),
  privileged: boolean("privileged").notNull().default(false),
  checksum: varchar("checksum", { length: 64 }).notNull().default(""),
  status: varchar("status", { length: 24 }).notNull().default("queued"),
  pageCount: integer("page_count").notNull().default(0),
  error: text("error").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalSources = pgTable("legal_sources", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  fileId: varchar("file_id", { length: 64 }).references(() => files.id, { onDelete: "set null" }),
  kind: varchar("kind", { length: 24 }).notNull().default("book"),
  title: varchar("title", { length: 500 }).notNull().default(""),
  authors: varchar("authors", { length: 500 }).notNull().default(""),
  publisher: varchar("publisher", { length: 300 }).notNull().default(""),
  edition: varchar("edition", { length: 160 }).notNull().default(""),
  jurisdiction: varchar("jurisdiction", { length: 160 }).notNull().default(""),
  court: varchar("court", { length: 240 }).notNull().default(""),
  citation: varchar("citation", { length: 300 }).notNull().default(""),
  publishedOn: varchar("published_on", { length: 10 }),
  licence: varchar("licence", { length: 300 }).notNull().default(""),
  sourceUrl: text("source_url").notNull().default(""),
  status: varchar("status", { length: 24 }).notNull().default("queued"),
  pageCount: integer("page_count").notNull().default(0),
  unitCount: integer("unit_count").notNull().default(0),
  checksum: varchar("checksum", { length: 64 }).notNull().default(""),
  supersedesId: varchar("supersedes_id", { length: 64 }).references((): any => legalSources.id, { onDelete: "set null" }),
  warnings: jsonb("warnings").$type<any[]>().notNull().default([]),
  error: text("error").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalSourceUnits = pgTable("legal_source_units", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceId: varchar("source_id", { length: 64 }).notNull().references(() => legalSources.id, { onDelete: "cascade" }),
  parentId: varchar("parent_id", { length: 64 }),
  unitType: varchar("unit_type", { length: 24 }).notNull().default(""),
  refLabel: varchar("ref_label", { length: 200 }).notNull().default(""),
  title: varchar("title", { length: 500 }).notNull().default(""),
  orderIndex: integer("order_index").notNull().default(0),
  pageStart: integer("page_start").notNull().default(1),
  charStart: integer("char_start").notNull().default(0),
  pageEnd: integer("page_end").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalSourcePages = pgTable("legal_source_pages", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceId: varchar("source_id", { length: 64 }).references(() => legalSources.id, { onDelete: "cascade" }),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).references(() => legalMatters.id, { onDelete: "cascade" }),
  page: integer("page").notNull(),
  text: text("text").notNull().default(""),
  method: varchar("method", { length: 24 }).notNull().default("digital"),
  checksum: varchar("checksum", { length: 64 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalCitations = pgTable("legal_citations", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceId: varchar("source_id", { length: 64 }).references(() => legalSources.id, { onDelete: "cascade" }),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).references(() => legalMatters.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 24 }).notNull().default(""),
  raw: varchar("raw", { length: 400 }).notNull().default(""),
  normalized: varchar("normalized", { length: 400 }).notNull().default(""),
  page: integer("page").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalCaseEvents = pgTable("legal_case_events", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  eventDate: varchar("event_date", { length: 10 }),
  title: varchar("title", { length: 300 }).notNull().default(""),
  description: text("description").notNull().default(""),
  eventType: varchar("event_type", { length: 40 }).notNull().default("other"),
  factStatus: varchar("fact_status", { length: 24 }).notNull().default("alleged"),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "set null" }),
  page: integer("page"),
  quote: text("quote").notNull().default(""),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalCaseHistoryVersions = pgTable("legal_case_history_versions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  summary: text("summary").notNull().default(""),
  snapshot: jsonb("snapshot").$type<any[]>().notNull().default([]),
  diff: jsonb("diff").$type<any[]>().notNull().default([]),
  approvedBy: varchar("approved_by", { length: 200 }).notNull().default(""),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalCaseHistoryChanges = pgTable("legal_case_history_changes", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  changeType: varchar("change_type", { length: 16 }).notNull().default(""),
  eventId: varchar("event_id", { length: 64 }).references(() => legalCaseEvents.id, { onDelete: "cascade" }),
  before: jsonb("before").$type<any>(),
  after: jsonb("after").$type<any>(),
  reason: text("reason").notNull().default(""),
  actor: varchar("actor", { length: 24 }).notNull().default("lawyer"),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "set null" }),
  page: integer("page"),
  quote: text("quote").notNull().default(""),
  confidence: integer("confidence").notNull().default(0),
  conflicts: jsonb("conflicts").$type<any[]>().notNull().default([]),
  state: varchar("state", { length: 16 }).notNull().default("proposed"),
  versionId: varchar("version_id", { length: 64 }).references(() => legalCaseHistoryVersions.id, { onDelete: "set null" }),
  fingerprint: varchar("fingerprint", { length: 64 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});
export const legalEvidenceItems = pgTable("legal_evidence_items", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "set null" }),
  eventId: varchar("event_id", { length: 64 }).references(() => legalCaseEvents.id, { onDelete: "set null" }),
  label: varchar("label", { length: 120 }).notNull().default(""),
  title: varchar("title", { length: 300 }).notNull().default(""),
  evidenceType: varchar("evidence_type", { length: 60 }).notNull().default("document"),
  page: integer("page"),
  quote: text("quote").notNull().default(""),
  party: varchar("party", { length: 200 }).notNull().default(""),
  status: varchar("status", { length: 24 }).notNull().default("unverified"),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalResearchQueries = pgTable("legal_research_queries", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).references(() => legalMatters.id, { onDelete: "cascade" }),
  question: text("question").notNull().default(""),
  jurisdiction: varchar("jurisdiction", { length: 160 }).notNull().default(""),
  status: varchar("status", { length: 24 }).notNull().default("completed"),
  answer: text("answer").notNull().default(""),
  answerSource: varchar("answer_source", { length: 24 }).notNull().default("none"),
  answerNote: text("answer_note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalResearchResults = pgTable("legal_research_results", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  queryId: varchar("query_id", { length: 64 }).notNull().references(() => legalResearchQueries.id, { onDelete: "cascade" }),
  rank: integer("rank").notNull().default(0),
  sourceId: varchar("source_id", { length: 64 }).references(() => legalSources.id, { onDelete: "set null" }),
  authorityType: varchar("authority_type", { length: 24 }).notNull().default(""),
  title: varchar("title", { length: 500 }).notNull().default(""),
  citation: varchar("citation", { length: 400 }).notNull().default(""),
  court: varchar("court", { length: 240 }).notNull().default(""),
  decidedOn: varchar("decided_on", { length: 10 }),
  page: integer("page").notNull().default(1),
  quote: text("quote").notNull().default(""),
  treatment: varchar("treatment", { length: 40 }).notNull().default("not_checked"),
  verification: varchar("verification", { length: 24 }).notNull().default("unverified"),
  verificationNote: text("verification_note").notNull().default(""),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalJudgmentTreatments = pgTable("legal_judgment_treatments", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  sourceId: varchar("source_id", { length: 64 }).notNull().references(() => legalSources.id, { onDelete: "cascade" }),
  treatment: varchar("treatment", { length: 24 }).notNull().default(""),
  byCitation: varchar("by_citation", { length: 400 }).notNull().default(""),
  court: varchar("court", { length: 240 }).notNull().default(""),
  decidedOn: varchar("decided_on", { length: 10 }),
  bySourceId: varchar("by_source_id", { length: 64 }).references(() => legalSources.id, { onDelete: "set null" }),
  page: integer("page"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalDrafts = pgTable("legal_drafts", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  draftType: varchar("draft_type", { length: 60 }).notNull().default(""),
  title: varchar("title", { length: 300 }).notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  content: text("content").notNull().default(""),
  citations: jsonb("citations").$type<any[]>().notNull().default([]),
  warnings: jsonb("warnings").$type<any[]>().notNull().default([]),
  generatedBy: varchar("generated_by", { length: 24 }).notNull().default("template"),
  status: varchar("status", { length: 24 }).notNull().default("draft"),
  version: integer("version").notNull().default(1),
  revisions: jsonb("revisions").$type<any[]>().notNull().default([]),
  historyVersion: integer("history_version"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalDeadlines = pgTable("legal_deadlines", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).notNull().references(() => legalMatters.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull().default(""),
  kind: varchar("kind", { length: 32 }).notNull().default("deadline"),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  court: varchar("court", { length: 240 }).notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: varchar("status", { length: 16 }).notNull().default("open"),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "set null" }),
  page: integer("page"),
  quote: text("quote").notNull().default(""),
  fingerprint: varchar("fingerprint", { length: 64 }).notNull().default(""),
  reminded: jsonb("reminded").$type<any[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const legalUpdates = pgTable("legal_updates", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  matterId: varchar("matter_id", { length: 64 }).references(() => legalMatters.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 32 }).notNull().default(""),
  title: varchar("title", { length: 400 }).notNull().default(""),
  summary: text("summary").notNull().default(""),
  sourceId: varchar("source_id", { length: 64 }).references(() => legalSources.id, { onDelete: "cascade" }),
  documentId: varchar("document_id", { length: 64 }).references(() => legalDocuments.id, { onDelete: "cascade" }),
  sourceUrl: text("source_url").notNull().default(""),
  effectiveOn: varchar("effective_on", { length: 10 }),
  impact: jsonb("impact").$type<any[]>().notNull().default([]),
  status: varchar("status", { length: 16 }).notNull().default("new"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
