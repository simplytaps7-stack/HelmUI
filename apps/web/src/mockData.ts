// @ts-nocheck
import type { AgentWorkspace, Workspace, Thread } from './types';
import { nowIso } from './utils';

// Empty starting state; everything a signed-in person sees comes from the API.
export const initialWorkspace: Workspace = {
  mode: 'sample',
  profile: { name: '', email: '' },
  drafts: [],
  mail: [],
  events: [],
  files: [],
  browsers: [],
  actions: [],
  activity: [],
  connections: [
    { id:'google', name:'Google', status:'disconnected', capabilities:['Read Gmail','Read calendar events','Read calendar list'] },
    { id:'computer', name:'Computer', status:'connected', capabilities:['Live desktop','Browser sessions'] },
  ],
  runtime: { provider:'sample', configured:true, openbotConfigured:false, richThreads:true, threads:'local' },
};

export const initialAgent: AgentWorkspace = {
  tasks: [],
  goals: [],
  monitors: [],
  ideas: [],
  memories: [],
  artifacts: [],
  notifications: [],
  identity: { name:'Helm', tone:'warm', avatar:'bunny', showChatUpdates:true },
  worker: { running:true, lastTickAt: nowIso() },
};

export const initialThreads: Thread[] = [{ id:'main', name:'Main chat', main:true, updatedAt: nowIso(), messages:[] }];
