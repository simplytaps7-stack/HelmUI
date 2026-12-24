// @ts-nocheck
import type { AgentWorkspace, Workspace, Thread } from './types';
import { nowIso } from './utils';

// Empty starting state: everything the user sees comes from the API.
export const initialWorkspace: Workspace = {
  mode: 'connected', profile: { name: '', email: '' }, drafts: [], mail: [], events: [], files: [], browsers: [], actions: [], activity: [], connections: [],
  runtime: { provider: '', configured: true, openbotConfigured: false, richThreads: true, threads: 'local' },
};

export const initialAgent: AgentWorkspace = {
  tasks: [], goals: [], monitors: [], ideas: [], memories: [], artifacts: [], notifications: [],
  identity: { name: 'HelmUI', tone: 'warm', avatar: 'bunny', showChatUpdates: true },
  worker: { running: true, lastTickAt: nowIso() },
};

export const initialThreads: Thread[] = [{ id: 'main', name: 'Main chat', main: true, updatedAt: nowIso(), messages: [] }];
