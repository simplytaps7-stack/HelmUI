// @ts-nocheck
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { playbookCopies, playbookKey, uniquePlaybooks } from './utils';
import { Circle, GitBranch, Maximize2, Minimize2, Play, Plus, RefreshCw, Save, Square, Trash2, Upload, Video, Wand2 } from 'lucide-react';
import { addEdge, Background, Controls, MiniMap, ReactFlow, useEdgesState, useNodesState, MarkerType } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api, type AgentRunCycleDto, type AgentRunDto, type AgentRunEventDto, type BrowserSessionDto, type PlaybookDto, type PlaybookGraphDto, type PlaybookStepDto, type PlaybookVersionDto, type WorkflowRecordingDto, type WorkflowRunDto } from './api';
import { Btn, Card, Empty, ErrorNotice, Field } from './ui';
import { useStore } from './store';

const kinds: PlaybookStepDto['kind'][] = ['desktop','browser','api','email_send','script','file','condition','approval'];
const KIND_INFO: Record<string, {label:string; does:string; needs:string; actions:{value:string; label:string; hint:string}[]}> = {
  browser: { label:'Browser', does:'Runs a real browser step (open page, click, type, screenshot).', needs:'Needs a browser session (Run session) + action + inputs.', actions:[
    {value:'navigate',label:'navigate',hint:'Open URL (url)'},
    {value:'open_url',label:'open_url',hint:'Open URL (url)'},
    {value:'click',label:'click',hint:'Click (x,y or selector)'},
    {value:'type',label:'type',hint:'Type text (text, optional selector)'},
    {value:'key',label:'key',hint:'Press key (key)'},
    {value:'scroll',label:'scroll',hint:'Scroll (deltaY)'},
    {value:'wait',label:'wait',hint:'Wait (ms)'},
    {value:'select',label:'select',hint:'Select option (selector,value)'},
    {value:'screenshot',label:'screenshot',hint:'Capture screenshot'},
    {value:'navigate_back',label:'navigate_back',hint:'Go back'},
    {value:'navigate_forward',label:'navigate_forward',hint:'Go forward'},
  ]},
  desktop: { label:'Desktop', does:'Runs a desktop action on the selected desktop session.', needs:'Needs a desktop session (Run session) + action + inputs.', actions:[
    {value:'open_url',label:'open_url',hint:'Open URL/app target (url)'},
    {value:'click',label:'click',hint:'Click (x,y)'},
    {value:'type',label:'type',hint:'Type text (text)'},
    {value:'key',label:'key',hint:'Press key (key)'},
    {value:'scroll',label:'scroll',hint:'Scroll (deltaY/x/y)'},
    {value:'wait',label:'wait',hint:'Wait (seconds/ms)'},
    {value:'wait_for',label:'wait_for',hint:'Wait for window/process'},
    {value:'launch',label:'launch',hint:'Launch command (command)'},
    {value:'bash',label:'bash',hint:'Run shell command (command)'},
    {value:'window_focus',label:'window_focus',hint:'Focus window (name/id)'},
    {value:'clipboard_set',label:'clipboard_set',hint:'Set clipboard (text)'},
    {value:'screenshot',label:'screenshot',hint:'Take screenshot'},
  ]},
  api: { label:'API / Tool', does:'Runs a deterministic backend tool (no LLM).', needs:'Needs tool name + input JSON. Runs in backend worker.', actions:[
    {value:'list_goals',label:'list_goals',hint:'List goals (input {})'},
    {value:'create_goal',label:'create_goal',hint:'Create goal (title, description?)'},
    {value:'list_tasks',label:'list_tasks',hint:'List tasks (status?/limit?)'},
    {value:'read_email',label:'read_email',hint:'Read email by id'},
    {value:'search_email',label:'search_email',hint:'Search email (q, limit?)'},
    {value:'draft_email',label:'draft_email',hint:'Create draft (to,subject,body)'},
    {value:'remember',label:'remember',hint:'Save memory (key,value)'},
    {value:'open_screen',label:'open_screen',hint:'UI navigation instruction (screen)'},
    {value:'skills_list',label:'skills_list',hint:'List approved skills'},
    {value:'skill_view',label:'skill_view',hint:'Load skill instructions (name)'},
    {value:'track_website',label:'track_website',hint:'Track website (url,instruction?)'},
    {value:'propose_event',label:'propose_event',hint:'Approval-gated calendar proposal'},
  ]},
  condition: { label:'Condition', does:'Checks a rule and stops run if false.', needs:'Needs expression. No external tool/session.', actions:[
    {value:'true',label:'true',hint:'Always pass (demo/test)'},
  ]},
  approval: { label:'Approval', does:'Pauses run and waits for human Approve/Deny.', needs:'Needs reason. Resume happens after approval.', actions:[
    {value:'manual_approval',label:'manual_approval',hint:'Ask human to approve before continuing'},
  ]},
  email_send: { label:'Email send (approval-gated)', does:'Creates an email.send action and waits for approval. Approved send is executed by action executor (not worker) with provider evidence; ambiguous outcomes stop as outcome_unknown (no resend).', needs:'Needs to+subject+body (or draftId). Runs in backend workflow worker.', actions:[
    {value:'send_email',label:'send_email',hint:'Inputs: to, subject, body (or draftId). No send before approval.'},
  ]},
  script: { label:'Script (not runnable yet)', does:'Planned script step.', needs:'Not executable yet (runner rejects no-fake-replay). Use API/Desktop for now.', actions:[] },
  file: { label:'File (not runnable yet)', does:'Planned file step.', needs:'Not executable yet (runner rejects no-fake-replay). Use API for now.', actions:[] },
};
const emptyStep = (n:number): PlaybookStepDto => ({ id: `step_${n}`, kind: 'desktop', title: '', inputs:{}, dependsOn:[], successCriteria:'', errorPolicy:'fail', requiresApproval:false, evidence:[] });
const pill = (tone: string, text: string) => {
  const color = tone === 'good' ? '#16a34a' : tone === 'bad' ? '#dc2626' : tone === 'warn' ? '#ca8a04' : '#6b7280';
  return <span style={{fontSize:'11px',fontWeight:600,color:'#fff',background:color,borderRadius:'999px',padding:'2px 8px'}}>{text}</span>;
};
const statusColor = (st:string) => st==='succeeded'?'#16a34a':st==='failed'?'#dc2626':(st==='waiting_approval'||st==='blocked')?'#ca8a04':st==='running'?'#2563eb':st==='skipped'?'#6b7280':st==='cancelled'?'#9f1239':'#9ca3af';
const statusLabel = (st:string) => st==='waiting_approval'?'approval required':(st||'pending');

export default function PlaybooksScreen() {
  const { autoWorkflowRecording, setAutoWorkflowRecording } = useStore() as any;
  const [allItems, setAllItems] = useState<PlaybookDto[]>([]);
  const items = useMemo(() => uniquePlaybooks(allItems), [allItems]);
  const [name, setName] = useState(''); const [desc, setDesc] = useState('');
  const [steps, setSteps] = useState<PlaybookStepDto[]>([emptyStep(1)]);
  const [sel, setSel] = useState<PlaybookDto|null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [runs, setRuns] = useState<WorkflowRunDto[]>([]);
  const [activeRun, setActiveRun] = useState<WorkflowRunDto|null>(null);
  const [runEvents, setRunEvents] = useState<any[]>([]);
  const esRef = useRef<EventSource|null>(null);
  const [workflowGraph, setWorkflowGraph] = useState<PlaybookGraphDto|null>(null);
  const [workflowGraphRunId, setWorkflowGraphRunId] = useState<string>('');
  const [workflowGraphError, setWorkflowGraphError] = useState<string>('');
  const [workflowDetailStepId, setWorkflowDetailStepId] = useState<string>('');
  const [agentRuns, setAgentRuns] = useState<AgentRunDto[]>([]);
  const [activeAgentRun, setActiveAgentRun] = useState<AgentRunDto|null>(null);
  const [agentCycles, setAgentCycles] = useState<AgentRunCycleDto[]>([]);
  const [agentEvents, setAgentEvents] = useState<AgentRunEventDto[]>([]);
  const [workspaceItems, setWorkspaceItems] = useState<any[]>([]);
  const [workspaceFilter, setWorkspaceFilter] = useState<'all'|'agent'|'workflow'|'linked'>('all');
  const [agentObjective, setAgentObjective] = useState('List my tasks and summarize what needs attention');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentReplaySeq, setAgentReplaySeq] = useState<number>(0);
  const [agentExpanded, setAgentExpanded] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);
  const [recordPanelOpen, setRecordPanelOpen] = useState(false);

  // AEX-S2: execution selection foundation (Agent Run default). Keep agent/workflow IDs+state separate.
  const [execKind, setExecKind] = useState<'agent'|'workflow'>('agent');
  const [selectedWorkflowRunId, setSelectedWorkflowRunId] = useState<string>('');

  const [sessions, setSessions] = useState<BrowserSessionDto[]>([]);
  const [recordings, setRecordings] = useState<WorkflowRecordingDto[]>([]);
  const [recSessionId, setRecSessionId] = useState('');
  const [recName, setRecName] = useState('');
  const [activeRec, setActiveRec] = useState<WorkflowRecordingDto|null>(null);
  const [recMsg, setRecMsg] = useState('');
  const [versions, setVersions] = useState<PlaybookVersionDto[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number|''>('');
  const [graph, setGraph] = useState<PlaybookGraphDto|null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string|null>(null);
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState([]);
  const [runSessionId, setRunSessionId] = useState('');
  const [flowExpanded, setFlowExpanded] = useState(false);
  const [replayIdx, setReplayIdx] = useState(0);
  const [replaying, setReplaying] = useState(false);

  const baseGraph = useMemo(() => {
    const runStates = ((activeRun?.stepRuns||activeRun?.stepStates||[]) as any[]);
    const src = (graph?.nodes?.length ? graph.nodes : steps.filter(s=>s.title.trim()||s.kind).map((s,i)=>({id:s.id,kind:s.kind,title:s.title,visual:s.kind==='desktop'||s.kind==='browser',order:i,status:'pending'}))) as any[];
    const nodes = src.map((n:any,i:number) => {
      const done = runStates.find((x:any)=>(x.stepId||x.id)===n.id);
      const stepDef = steps.find((s:any)=>s.id===n.id);
      const st = String(done?.status || n.status || 'pending');
      const color = statusColor(st);
      const visual = n.visual || n.kind==='desktop' || n.kind==='browser';
      const evCount = Array.isArray((stepDef as any)?.evidence) ? (stepDef as any).evidence.length : 0;
      const action = String((stepDef as any)?.inputs?.action || (stepDef as any)?.inputs?.tool || (stepDef as any)?.inputs?.url || (stepDef as any)?.inputs?.reason || '').slice(0, 34);
      const isCurrent = activeRun?.currentStepId === String(n.id) || (st === 'running' || st === 'waiting_approval');
      return {
        id: String(n.id || `step_${i+1}`),
        position: { x: 40 + (i % 4) * 260, y: 40 + Math.floor(i / 4) * 140 },
        data: { label: `Step ${i+1}: ${n.title || n.kind}`, meta: `${n.kind}${visual ? ' · visual' : ' · backend'} · ${statusLabel(st)}${action ? ` · ${action}` : ''}${activeRun?.currentStepId===String(n.id)?' · current':''}`, kind:n.kind, title:n.title || n.id, status:st, visual, evidenceCount: evCount },
        style: { border: `${isCurrent ? 3 : 2}px solid ${color}`, borderRadius: 12, padding: 10, minWidth: 230, background: isCurrent ? 'var(--accent-soft, #eff6ff)' : 'var(--surface)', color: 'var(--text,#111)', whiteSpace:'pre-line' as const },
      };
    });
    const srcEdges = (graph?.edges?.length ? graph.edges : []) as any[];
    const edges = srcEdges.length
      ? srcEdges.map((e:any)=>({ id: String(e.id), source: String(e.from), target: String(e.to), animated: runStates.find((x:any)=>(x.stepId||x.id)===e.to)?.status==='running', label: e.kind==='dependsOn' ? 'dep' : '', markerEnd:{type:MarkerType.ArrowClosed} }))
      : nodes.slice(1).map((n:any,i:number)=>({ id: `${nodes[i].id}->${n.id}`, source: String(nodes[i].id), target: String(n.id), animated: runStates.find((x:any)=>(x.stepId||x.id)===n.id)?.status==='running', markerEnd:{type:MarkerType.ArrowClosed} }));
    return { nodes, edges };
  }, [graph, steps, activeRun]);

  useEffect(() => { setRfNodes(baseGraph.nodes as any); setRfEdges(baseGraph.edges as any); }, [baseGraph.nodes.length, baseGraph.edges.length, activeRun?.id, activeRun?.status, selectedVersion, sel?.id, setRfNodes, setRfEdges]);

  const onConnect = useCallback((params:any) => setRfEdges((eds) => addEdge({ ...params, markerEnd:{type:MarkerType.ArrowClosed}, label:'dep' }, eds)), [setRfEdges]);

  const selectedNode = useMemo(() => rfNodes.find((n:any)=>n.id===selectedNodeId) || null, [rfNodes, selectedNodeId]);
  const selectedStepState = useMemo(() => ((activeRun?.stepRuns||activeRun?.stepStates||[]) as any[]).find((s:any)=>(s.stepId||s.id)===selectedNodeId) || null, [activeRun, selectedNodeId]);
  const selectedStep = useMemo(() => steps.find((s:any)=>s.id===selectedNodeId) || null, [steps, selectedNodeId]);
  const sourceRecording = useMemo(() => {
    const byDraft = recordings.find(r => r.draftPlaybookId && sel?.id && r.draftPlaybookId === sel.id);
    if (byDraft) return byDraft;
    const byName = sel?.name ? recordings.find(r => String(r.name || '').includes(String(sel.name).replace(/^Draft from\s+/i,'').slice(0,24))) : null;
    return byName || recordings.find(r => Array.isArray(r.evidence) && r.evidence.some((e:any)=>e?.path||e?.video?.path)) || null;
  }, [recordings, sel?.id, sel?.name]);
  const replayItems = useMemo(() => {
    const own = Array.isArray((selectedStep as any)?.evidence) ? (selectedStep as any).evidence : [];
    const src = Array.isArray((sourceRecording as any)?.evidence) ? (sourceRecording as any).evidence : [];
    const ev = own.some((e:any)=>e?.path||e?.video?.path) ? own : [...own, ...src];
    return ev.map((e:any, i:number) => {
      const href = e?.path || e?.video?.path;
      const isImg = typeof href === 'string' && (/\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(href) || e?.type === 'kde_screenshot');
      const isVid = typeof href === 'string' && (/\.(mp4|webm|mov)(\?|$)/i.test(href) || e?.type === 'kde_workflow');
      const label = e?.type === 'kde_workflow' ? 'Recording video' : e?.type === 'kde_screenshot' ? `Screenshot ${i+1}` : (e?.type || `Evidence ${i+1}`);
      return { ...e, href, isImg, isVid, label, i };
    }).filter((e:any) => e.href);
  }, [selectedStep, sourceRecording]);
  useEffect(() => { setReplayIdx(0); setReplaying(false); }, [selectedNodeId, replayItems.length]);
  useEffect(() => {
    if (!replaying || replayItems.length < 2) return;
    const t = window.setInterval(() => setReplayIdx((v) => (v + 1) % replayItems.length), 1200);
    return () => window.clearInterval(t);
  }, [replaying, replayItems.length]);

  const load = async () => { try { const r = await api.get<{playbooks:PlaybookDto[]}>('/v1/playbooks'); setAllItems(r.playbooks||[]); } catch(e:any){ setErr(e?.message||'Failed to load playbooks'); } };
  const loadSessions = async () => {
    try {
      const [d,b] = await Promise.all([
        api.get<{sessions:BrowserSessionDto[]}>('/v1/computer/sessions').catch(()=>({sessions:[]})),
        api.get<{sessions:BrowserSessionDto[]}>('/v1/browser/sessions').catch(()=>({sessions:[]})),
      ]);
      const all = [...(d.sessions||[]), ...(b.sessions||[])].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
      setSessions(all);
      if (!recSessionId && all[0]) setRecSessionId(all[0].id);
    } catch {}
  };
  const loadRecordings = async () => { try { const r = await api.get<{recordings:WorkflowRecordingDto[]}>('/v1/workflow-recordings'); setRecordings(r.recordings||[]); const active = (r.recordings||[]).find(x=>x.status==='recording'); if (active) setActiveRec(active); } catch {} };
  const loadAgentRuns = async () => { try { const r = await api.get<{runs:AgentRunDto[]}>('/v1/agent/runs'); setAgentRuns(r.runs||[]); } catch {} };
  const loadWorkspaceRuns = async () => { try { const r = await api.get<{items:any[]; agentRuns:AgentRunDto[]; workflowRuns:WorkflowRunDto[]}>('/v1/execution/runs'); setWorkspaceItems(r.items||[]); if (Array.isArray(r.agentRuns)) setAgentRuns(r.agentRuns as any); } catch {} };
  const loadAgentRun = async (id:string) => { try { const r = await api.get<{run:AgentRunDto; cycles:AgentRunCycleDto[]; events:AgentRunEventDto[]}>(`/v1/agent/runs/${id}`); setActiveAgentRun(r.run); setAgentCycles(r.cycles||[]); setAgentEvents(r.events||[]); } catch(e:any){ setErr(e?.message||'Failed to load agent run'); } };
  const AEX_SELECTED_KEY = 'helm.aex.selected';
  useEffect(() => { void load(); void loadSessions(); void loadRecordings(); void loadAgentRuns(); void loadWorkspaceRuns(); }, []);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(AEX_SELECTED_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (typeof v?.workflowDetailStepId === 'string') setWorkflowDetailStepId(v.workflowDetailStepId);
      if (v?.kind === 'workflow' && typeof v.workflowRunId === 'string' && v.workflowRunId) {
        setExecKind('workflow'); setSelectedWorkflowRunId(v.workflowRunId); void openWorkflowRunById(v.workflowRunId);
      } else if (v?.kind === 'agent' && typeof v.agentRunId === 'string' && v.agentRunId) {
        setExecKind('agent'); void loadAgentRun(v.agentRunId);
      }
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { try { localStorage.setItem(AEX_SELECTED_KEY, JSON.stringify({ kind: execKind, workflowRunId: selectedWorkflowRunId || activeRun?.id || '', agentRunId: activeAgentRun?.id || '', workflowDetailStepId: workflowDetailStepId || '' })); } catch {} }, [execKind, selectedWorkflowRunId, activeRun?.id, activeAgentRun?.id, workflowDetailStepId]);
  useEffect(() => {
    if (!activeAgentRun?.id) return;
    if (['completed','failed','blocked','cancelled'].includes(activeAgentRun.status)) return;
    const t = window.setInterval(() => { void loadAgentRun(activeAgentRun.id); void loadAgentRuns(); void loadWorkspaceRuns(); }, 2000);
    return () => window.clearInterval(t);
  }, [activeAgentRun?.id, activeAgentRun?.status]);

  useEffect(() => { setAgentReplaySeq(0); }, [activeAgentRun?.id]);

  useEffect(() => {
    let cancelled = false;
    const run = activeRun;
    if (!run?.playbookId || !run?.playbookVersion) { setWorkflowGraph(null); setWorkflowGraphRunId(''); setWorkflowGraphError(''); return; }
    const key = `${run.id}:${run.playbookId}:${run.playbookVersion}`;
    if (key === workflowGraphRunId && workflowGraph) return;
    (async () => {
      try {
        setWorkflowGraphError('');
        const r = await api.get<{graph:PlaybookGraphDto}>(`/v1/playbooks/${encodeURIComponent(run.playbookId)}/graph?version=${encodeURIComponent(String(run.playbookVersion))}`);
        if (cancelled) return;
        setWorkflowGraph(r.graph || null);
        setWorkflowGraphRunId(key);
      } catch (e:any) {
        if (cancelled) return;
        setWorkflowGraph(null);
        setWorkflowGraphRunId(key);
        setWorkflowGraphError(String(e?.message || 'Failed to load saved playbook version graph'));
      }
    })();
    return () => { cancelled = true; };
  }, [activeRun?.id, activeRun?.playbookId, activeRun?.playbookVersion]);
  useEffect(() => {
    if (runSessionId) return;
    const needsDesktop = steps.some(s=>s.kind==='desktop');
    const needsBrowser = steps.some(s=>s.kind==='browser');
    const want = needsDesktop ? 'desktop' : needsBrowser ? 'browser' : '';
    if (!want) return;
    const match = sessions.find((s:any)=>s.mode===want && s.status!=='closed' && s.status!=='error');
    if (match) setRunSessionId(match.id);
  }, [steps, sessions, runSessionId]);

  const loadRuns = async (playbookId: string) => {
    try { const r = await api.get<{runs:WorkflowRunDto[]}>(`/v1/playbooks/${playbookId}/runs`); setRuns(r.runs || []); } catch(e:any){ setErr(e?.message||'Failed to load runs'); }
  };
  const loadRun = async (id: string) => {
    try {
      const r = await api.get<{run:WorkflowRunDto}>(`/v1/workflow-runs/${id}`);
      setActiveRun((prev) => (prev?.id && prev.id !== id ? prev : r.run));
      if (execKind === 'workflow') setSelectedWorkflowRunId(id);
    } catch(e:any){ setErr(e?.message||'Failed to load run'); }
  };
  useEffect(() => () => { try { esRef.current?.close(); } catch {} }, []);
  useEffect(() => {
    if (!activeRun?.id) return;
    if (["succeeded","failed","cancelled"].includes(activeRun.status)) return;
    const t = window.setInterval(() => {
      void loadRun(activeRun.id);
      if (sel?.id) void loadRuns(sel.id);
      void loadWorkspaceRuns();
    }, 2000);
    return () => window.clearInterval(t);
  }, [activeRun?.id, activeRun?.status, sel?.id]);
  const watchRun = (id: string) => {
    try { esRef.current?.close(); } catch {}
    setRunEvents([]);
    const es = new EventSource(`/v1/workflow-runs/${id}/events`);
    esRef.current = es;
    es.onmessage = (ev) => { try { const data = JSON.parse(ev.data); setRunEvents((prev) => [...prev.slice(-99), data]); } catch {} };
    es.addEventListener('done', () => { void loadRun(id); if (sel?.id) void loadRuns(sel.id); void loadWorkspaceRuns(); try { es.close(); } catch {} if (esRef.current === es) esRef.current = null; });
    es.onerror = () => { /* browser EventSource auto-reconnects; server supports Last-Event-ID */ };
  };

  const loadVersions = async (playbookId:string, version?:number) => {
    const r = await api.get<{versions:PlaybookVersionDto[]}>(`/v1/playbooks/${playbookId}/versions`);
    const vs = r.versions || [];
    setVersions(vs);
    const v = version || vs[0]?.version || 0;
    if (v) { setSelectedVersion(v); await loadGraph(playbookId, v); }
    return vs;
  };
  const loadGraph = async (playbookId:string, version:number) => {
    try { const r = await api.get<{graph:PlaybookGraphDto}>(`/v1/playbooks/${playbookId}/graph?version=${version}`); setGraph(r.graph || null); } catch { setGraph(null); }
  };
  const pickVersion = async (playbookId:string, version:number) => {
    const r = await api.get<{version:PlaybookVersionDto}>(`/v1/playbooks/${playbookId}/versions/${version}`);
    setSelectedVersion(version);
    setName(r.version.name); setDesc(r.version.description||''); setSteps(r.version.steps?.length ? r.version.steps : [emptyStep(1)]);
    setSelectedNodeId(null);
    await loadGraph(playbookId, version);
  };
  const pick = async (p:PlaybookDto) => {
    try {
      setBuilderOpen(true);
      setErr(''); setSel(p); setName(p.name); setDesc(p.description||'');
      const full = await api.get<{playbook:PlaybookDto}>(`/v1/playbooks/${p.id}`);
      const latest = full.playbook?.latest;
      setSel(full.playbook); setName(full.playbook.name); setDesc(full.playbook.description||'');
      setSteps(latest?.steps?.length ? latest.steps : [emptyStep(1)]);
      setActiveRun(null); setRunEvents([]); setSelectedNodeId(null);
      await loadRuns(p.id);
      await loadVersions(p.id, latest?.version);
    } catch(e:any){ setErr(e?.message||'Failed to load playbook'); }
  };

  const cleanSteps = () => {
    const byId = new Map(steps.map((s:any)=>[s.id,s]));
    const orderedNodes = [...rfNodes].sort((a:any,b:any)=>(a.position?.y||0)-(b.position?.y||0) || (a.position?.x||0)-(b.position?.x||0));
    const depsByTarget = new Map<string,string[]>();
    for (const e of rfEdges as any[]) { const tgt=String(e.target), src=String(e.source); if(!tgt||!src||tgt===src) continue; const arr=depsByTarget.get(tgt)||[]; if(!arr.includes(src)) arr.push(src); depsByTarget.set(tgt,arr); }
    const source = orderedNodes.length ? orderedNodes : steps.map((s:any)=>({id:s.id,data:{kind:s.kind,title:s.title}}));
    return source.map((n:any,i:number)=>{
      const base:any = byId.get(String(n.id)) || {};
      const kind = (n.data?.kind ?? base.kind ?? 'desktop');
      const title = String((n.data?.title ?? base.title ?? n.id) || '').trim();
      const inputs = (base.inputs && typeof base.inputs === 'object' && !Array.isArray(base.inputs)) ? base.inputs : {};
      const successCriteria = typeof base.successCriteria === 'string' ? base.successCriteria : '';
      const errorPolicy = (base.errorPolicy === 'continue' || base.errorPolicy === 'retry' || base.errorPolicy === 'fail') ? base.errorPolicy : 'fail';
      const requiresApproval = !!base.requiresApproval;
      const evidence = Array.isArray(base.evidence) ? base.evidence : [];
      const deps = depsByTarget.get(String(n.id)) || (Array.isArray(base.dependsOn) ? base.dependsOn : []);
      return { id: String(n.id), kind, title, inputs, dependsOn: deps, successCriteria, errorPolicy, requiresApproval, evidence };
    }).filter((s:any)=>String(s.title||'').trim()).map((s:any,i:number)=>({ ...s, id:s.id||`step_${i+1}` }));
  };
  const saveNew = async () => { if (!name.trim()) return; setBusy(true); setErr(''); try { const clean = cleanSteps(); if (allItems.some(p => playbookKey(p.name, p.latest?.steps) === playbookKey(name, clean))) throw new Error(`You already have this playbook: ${name.trim()}`); await api.post('/v1/playbooks', { name:name.trim(), description:desc, steps:clean }); setName(''); setDesc(''); setSteps([emptyStep(1)]); setSel(null); await load(); } catch(e:any){ setErr(e?.message||'Save failed'); } finally { setBusy(false); } };
  const saveVersion = async () => { if (!sel || !name.trim()) return; setBusy(true); setErr(''); try { const clean = cleanSteps(); if (!clean.length) throw new Error('Add at least one step title'); await api.patch(`/v1/playbooks/${sel.id}`, { name:name.trim(), description:desc }); await api.post(`/v1/playbooks/${sel.id}/versions`, { name:name.trim(), description:desc, steps:clean }); await load(); await pick(sel); } catch(e:any){ setErr(e?.message||'Save failed'); } finally { setBusy(false); } };

  const saveGraphAsDraft = async () => {
    if (!sel || !name.trim()) { setErr('Select a playbook first.'); return; }
    setBusy(true); setErr('');
    try {
      const byId = new Map(steps.map(s=>[s.id,s]));
      const orderedNodes = [...rfNodes].sort((a:any,b:any)=>(a.position?.y||0)-(b.position?.y||0) || (a.position?.x||0)-(b.position?.x||0));
      const depsByTarget = new Map<string,string[]>();
      for (const e of rfEdges as any[]) {
        const tgt = String(e.target); const src = String(e.source);
        if (!tgt || !src || tgt===src) continue;
        const arr = depsByTarget.get(tgt) || []; if (!arr.includes(src)) arr.push(src); depsByTarget.set(tgt, arr);
      }
      const clean = orderedNodes.map((n:any) => {
        const base:any = byId.get(String(n.id)) || {};
        const kind = (n.data?.kind ?? base.kind ?? 'desktop');
        const title = String(n.data?.title || base.title || n.id || '').trim();
        const inputs = (base.inputs && typeof base.inputs === 'object' && !Array.isArray(base.inputs)) ? base.inputs : {};
        const successCriteria = typeof base.successCriteria === 'string' ? base.successCriteria : '';
        const errorPolicy = (base.errorPolicy === 'continue' || base.errorPolicy === 'retry' || base.errorPolicy === 'fail') ? base.errorPolicy : 'fail';
        const requiresApproval = !!base.requiresApproval;
        const evidence = Array.isArray(base.evidence) ? base.evidence : [];
        return { id: String(n.id), kind, title, inputs, dependsOn: depsByTarget.get(String(n.id)) || (Array.isArray(base.dependsOn) ? base.dependsOn : []), successCriteria, errorPolicy, requiresApproval, evidence };
      }).filter((s:any)=>String(s.title||'').trim());
      if (!clean.length) throw new Error('Graph has no named steps to save');
      await api.patch(`/v1/playbooks/${sel.id}`, { name:name.trim(), description:desc });
      const r = await api.post<{version:PlaybookVersionDto}>(`/v1/playbooks/${sel.id}/versions`, { name:name.trim(), description:desc, status:'draft', steps: clean });
      await load(); await loadVersions(sel.id, r.version?.version); await pickVersion(sel.id, r.version?.version);
      setRecMsg(`Saved graph as draft v${r.version?.version}.`);
    } catch(e:any){ setErr(e?.message||'Save graph failed'); } finally { setBusy(false); }
  };

  const publishVersion = async () => { if (!sel || !selectedVersion) return; setBusy(true); setErr(''); try { await api.post(`/v1/playbooks/${sel.id}/versions/${selectedVersion}/publish`, {}); await loadVersions(sel.id, Number(selectedVersion)); await load(); } catch(e:any){ setErr(e?.message||'Publish failed'); } finally { setBusy(false); } };
  const suggestFix = async () => { if (!activeRun || activeRun.status !== 'failed') return; setBusy(true); setErr(''); try { const r = await api.post<any>(`/v1/workflow-runs/${activeRun.id}/suggest-fix`, { note: 'Suggested fix from failed run (manual review required).' }); await load(); if (sel) { await loadVersions(sel.id, r?.draftVersion?.version); await pickVersion(sel.id, r?.draftVersion?.version); } } catch(e:any){ setErr(e?.message||'Suggest fix failed'); } finally { setBusy(false); } };

  const saveRunAsPlaybook = async () => {
    if (!activeRun || activeRun.status !== 'succeeded') return;
    setBusy(true); setErr('');
    try {
      const r = await api.post<any>(`/v1/workflow-runs/${activeRun.id}/save-playbook`, {});
      await load();
      const pbId = r?.playbook?.id;
      if (pbId) {
        const pb = await api.get<{playbook:PlaybookDto}>(`/v1/playbooks/${pbId}`);
        await pick(pb.playbook);
        setRecMsg(`Saved run as draft playbook ${r?.playbook?.name || pbId} v${r?.version?.version || 1}.`);
      }
    } catch(e:any) { setErr(e?.message||'Save run as playbook failed'); }
    finally { setBusy(false); }
  };
  const remove = async (id:string) => { const one = allItems.find(p => p.id===id); const copies = one ? playbookCopies(allItems, one) : []; if (!window.confirm(copies.length ? `Delete this playbook and its ${copies.length} identical ${copies.length===1?'copy':'copies'}, with their run history?` : 'Delete playbook?')) return; setBusy(true); setErr(''); try { for (const c of copies) await api.delete(`/v1/playbooks/${c.id}`); await api.delete(`/v1/playbooks/${id}`); if (sel?.id===id) { setSel(null); setName(''); setDesc(''); setSteps([emptyStep(1)]); setRuns([]); setActiveRun(null); setRunEvents([]); try { esRef.current?.close(); } catch {} } await load(); } catch(e:any){ setErr(e?.message||'Delete failed'); } finally { setBusy(false); } };

  const setStep = (i:number, patch:Partial<PlaybookStepDto>) => {
    setSteps(ss => ss.map((s,idx)=> idx===i ? { ...s, ...patch } : s));
    const id = steps[i]?.id;
    if (id && (patch.title !== undefined || patch.kind !== undefined)) {
      setRfNodes((nds:any[]) => nds.map(n => n.id===id ? ({ ...n, data: { ...n.data, title: patch.title ?? n.data?.title, kind: patch.kind ?? n.data?.kind, label: `${n.data?.label?.split('. ')[0]||''}. ${patch.title ?? n.data?.title}` , meta: `${patch.kind ?? n.data?.kind}${(patch.kind ?? n.data?.kind)==='desktop'||(patch.kind ?? n.data?.kind)==='browser' ? ' · visual' : ' · backend'} · ${n.data?.status||'pending'}` } }) : n));
    }
  };

  const addNode = () => {
    const n = steps.length + 1;
    const s = emptyStep(n);
    s.id = `step_${Date.now().toString().slice(-6)}_${n}`;
    setSteps(ss=>[...ss, s]);
    setRfNodes((nds:any[]) => [...nds, { id:s.id, position:{ x: 40 + (nds.length % 4) * 260, y: 40 + Math.floor(nds.length / 4) * 140 }, data:{ label:`${nds.length+1}. ${s.title||s.id}`, meta:`${s.kind} · visual · pending`, kind:s.kind, title:s.title, status:'pending', visual:true }, style:{ border:'1px solid #9ca3af', borderRadius:12, padding:10, minWidth:220, background:'var(--surface)', color:'var(--text,#111)' } }]);
  };

  const removeSelectedNode = () => {
    if (!selectedNodeId) return;
    setSteps(ss => ss.filter(s=>s.id!==selectedNodeId));
    setRfNodes((nds:any[]) => nds.filter(n=>n.id!==selectedNodeId));
    setRfEdges((eds:any[]) => eds.filter(e=>e.source!==selectedNodeId && e.target!==selectedNodeId));
    setSelectedNodeId(null);
  };

  const runPlaybook = async () => {
    if (!sel) return; setBusy(true); setErr('');
    try {
      const session = sessions.find((x:any)=>x.id===runSessionId) || null;
      const input:any = { source: 'web-ui' };
      if (session?.id) {
        input.sessionId = session.id;
        if (session.mode === 'browser') input.browserSessionId = session.id;
        if (session.mode === 'desktop') input.desktopSessionId = session.id;
      }
      const body:any = { input };
      if (selectedVersion) body.version = Number(selectedVersion);
      const r = await api.post<{run:WorkflowRunDto}>(`/v1/playbooks/${sel.id}/runs`, body);
      setActiveRun(r.run); watchRun(r.run.id); await loadRuns(sel.id);
    } catch(e:any){ setErr(e?.message||'Run failed'); } finally { setBusy(false); }
  };
  const cancelRun = async () => {
    if (!activeRun) return; setBusy(true); setErr('');
    try { const r = await api.post<{run:WorkflowRunDto}>(`/v1/workflow-runs/${activeRun.id}/cancel`, {}); setActiveRun(r.run); if (sel?.id) await loadRuns(sel.id); } catch(e:any){ setErr(e?.message||'Cancel failed'); } finally { setBusy(false); }
  };

  const openWorkflowRunById = async (runId:string) => {
    try {
      setErr('');
      setSelectedWorkflowRunId(runId);
      const r = await api.get<{run:WorkflowRunDto}>(`/v1/workflow-runs/${runId}`);
      const run = r.run;
      if (run?.playbookId) {
        const full = await api.get<{playbook:PlaybookDto}>(`/v1/playbooks/${run.playbookId}`);
        setSel(full.playbook || null);
        await loadRuns(run.playbookId);
        if (run.playbookVersion) { setSelectedVersion(run.playbookVersion); await loadGraph(run.playbookId, run.playbookVersion); }
      }
      setActiveRun(run); if (!["succeeded","failed","cancelled"].includes(String(run.status||''))) watchRun(runId); else { try { esRef.current?.close(); } catch {}; esRef.current = null; }
      await loadWorkspaceRuns();
    } catch(e:any){ setErr(e?.message||'Failed to load workflow run'); }
  };

  const startAgentRun = async () => {
    if (!agentObjective.trim()) return;
    setAgentBusy(true); setErr('');
    try {
      const r = await api.post<{run:AgentRunDto}>('/v1/agent/runs', { objective: agentObjective.trim() });
      setActiveAgentRun(r.run); setAgentCycles([]); setAgentEvents([]);
      await loadAgentRuns(); await loadAgentRun(r.run.id); await loadWorkspaceRuns();
    } catch(e:any){ setErr(e?.message||'Failed to start agent run'); } finally { setAgentBusy(false); }
  };
  const cancelAgentRun = async () => {
    if (!activeAgentRun?.id) return; setAgentBusy(true);
    try { await api.post(`/v1/agent/runs/${activeAgentRun.id}/cancel`, {}); await loadAgentRun(activeAgentRun.id); await loadAgentRuns(); await loadWorkspaceRuns(); } catch(e:any){ setErr(e?.message||'Failed to cancel agent run'); } finally { setAgentBusy(false); }
  };


  const workflowExecGraph = useMemo(() => {
    const run = activeRun;
    const stepRuns = ((run?.stepRuns || run?.stepStates || []) as any[]);
    const byId = new Map<string, any>();
    for (const s of stepRuns) { const id = String(s?.stepId || s?.id || ''); if (id) byId.set(id, s); }
    const g = workflowGraph && workflowGraph.playbookId === run?.playbookId && Number(workflowGraph.version) === Number(run?.playbookVersion) ? workflowGraph : null;
    const nodesSrc = (g?.nodes || []) as any[];
    const edgesSrc = (g?.edges || []) as any[];
    const baseX = 40; const baseY = 30; const colW = 320; const rowH = 150;
    const nodes:any[] = [];
    const usedStepIds = new Set<string>();

    const pushNode = (id:string, x:number, y:number, label:string, meta:string, st:string, extra?:any) => {
      const color = statusColor(st==='completed'?'succeeded':st);
      nodes.push({ id, position:{x,y}, data:{label:(<div style={{display:'flex',flexDirection:'column',gap:4}}><div style={{fontWeight:700,fontSize:12,lineHeight:1.25}}>{label}</div><div style={{fontSize:11,opacity:.85,whiteSpace:'normal',wordBreak:'break-word'}}>{meta}</div><div style={{fontSize:10,color,fontWeight:700}}>{statusLabel(String(st))}</div></div>)}, draggable:false, selectable:true, style:{ border:`2px solid ${color}`, borderRadius:12, padding:10, minWidth:280, maxWidth:360, background: workflowDetailStepId===id ? 'var(--accent-soft,#eff6ff)' : 'var(--surface)', color:'var(--text,#111)', boxShadow:'0 1px 2px rgba(0,0,0,.04)' }, ...(extra||{}) });
    };

    nodesSrc.forEach((n:any, i:number) => {
      const id = String(n.id || `step_${i+1}`);
      const sr = byId.get(id);
      if (sr) usedStepIds.add(id);
      const st = String(sr?.status || 'pending');
      const metaParts = [n.kind ? String(n.kind) : null, sr?.error ? `error: ${String(sr.error).slice(0,60)}` : null, sr?.actionId ? `approval action ${String(sr.actionId).slice(0,12)}` : null].filter(Boolean);
      pushNode(id, baseX + (i % 3) * colW, baseY + Math.floor(i/3) * rowH, `${n.title || id}`, metaParts.join(' · ') || `step ${i+1}`, st);
    });

    const edges = edgesSrc.map((e:any) => {
      const from = String(e.from || e.source || ''); const to = String(e.to || e.target || '');
      const st = String(byId.get(to)?.status || 'pending');
      return { id: String(e.id || `${from}->${to}`), source: from, target: to, markerEnd:{type:MarkerType.ArrowClosed}, animated: st==='running', label: e.kind==='dependsOn' ? 'dep' : undefined };
    }).filter((e:any)=>e.source && e.target && nodes.some((n:any)=>n.id===e.source) && nodes.some((n:any)=>n.id===e.target));

    if (!nodes.length && stepRuns.length) {
      stepRuns.forEach((s:any, i:number) => {
        const id = String(s?.stepId || s?.id || `step_${i+1}`); usedStepIds.add(id);
        pushNode(id, baseX + (i % 3) * colW, baseY + Math.floor(i/3) * rowH, `${s?.title || id}`, `${s?.kind||'step'}${s?.error ? ` · ${String(s.error).slice(0,60)}` : ''}`, String(s?.status||'pending'));
      });
    }

    const unmapped = stepRuns.filter((s:any) => { const id = String(s?.stepId || s?.id || ''); return id && !usedStepIds.has(id); });
    const selectedStep = byId.get(workflowDetailStepId) || null;
    return { nodes, edges, unmapped, selectedStep, graphLoaded: !!g, graph: g, stepCount: stepRuns.length };
  }, [activeRun, workflowGraph, workflowDetailStepId]);

  const agentGraph = useMemo(() => {
    const evs = [...agentEvents].sort((a:any,b:any)=>(a.seq||0)-(b.seq||0));
    const replayLimit = evs.length ? Math.max(1, Math.min(agentReplaySeq || evs.length, evs.length)) : 0;
    const shown = replayLimit ? evs.slice(0, replayLimit) : evs;
    const nodes:any[] = [];
    const edges:any[] = [];
    const statusFor = (s:string) => statusColor(s==='completed'?'succeeded':s);
    const baseY = 30;
    const baseX = 40;
    const addNode = (id:string, x:number, y:number, label:string, meta:string, st:string) => {
      const color = statusFor(st);
      nodes.push({ id, position:{x,y}, data:{label:(<div style={{display:'flex',flexDirection:'column',gap:4}}><div style={{fontWeight:700,fontSize:12,lineHeight:1.25}}>{label}</div><div style={{fontSize:11,opacity:.85,whiteSpace:'normal',wordBreak:'break-word'}}>{meta}</div><div style={{fontSize:10,color,fontWeight:600}}>{st}</div></div>)}, draggable:false, selectable:false, style:{ border:`2px solid ${color}`, borderRadius:12, padding:10, minWidth:280, maxWidth:360, background:'var(--surface)', color:'var(--text,#111)', boxShadow:'0 1px 2px rgba(0,0,0,.04)' } });
    };
    addNode('start', baseX, baseY, 'Run started', activeAgentRun?.objective ? String(activeAgentRun.objective).slice(0, 80) : 'Objective', activeAgentRun ? (activeAgentRun.status==='queued'?'pending':'running') : 'pending');
    let last = 'start';
    let x = baseX;
    let y = baseY + 130;
    const byCycle = new Map<number, AgentRunCycleDto>();
    for (const c of agentCycles) byCycle.set(c.cycleNo, c);
    const cycleNos = Array.from(new Set(shown.map((e:any)=>e.cycleNo).filter((n:any)=>typeof n==='number'))).sort((a:any,b:any)=>a-b) as number[];
    for (const cn of cycleNos) {
      const c = byCycle.get(cn);
      const cycleEvents = shown.filter((e:any)=>e.cycleNo===cn);
      const failed = cycleEvents.some((e:any)=>String(e.event).includes('fail') || String(e.event).includes('error'));
      const waiting = cycleEvents.some((e:any)=>String(e.event).includes('approval') || String(e.event).includes('waiting'));
      const done = cycleEvents.some((e:any)=>String(e.event).includes('completed')) || c?.status==='completed';
      const st = failed ? 'failed' : waiting ? 'waiting_approval' : done ? 'succeeded' : 'running';
      const tool = c?.selectedTool || (cycleEvents.find((e:any)=>e?.data?.tool)?.data as any)?.tool || 'tool';
      const id = `cycle_${cn}`;
      addNode(id, x, y, `Cycle ${cn}: ${tool}`, `tool=${tool} · ${c?.status||st}`, st);
      edges.push({ id:`${last}->${id}`, source:last, target:id, markerEnd:{type:MarkerType.ArrowClosed}, animated: st==='running' });
      last = id;
      // workflow invocation / approval markers as side nodes
      const wf = cycleEvents.find((e:any)=>String(e.event).includes('workflow') || (e?.data as any)?.workflowRunId);
      if (wf) {
        const wid = `wf_${cn}`;
        addNode(wid, x + 300, y, 'Workflow invocation', `workflowRunId=${String((wf.data as any)?.workflowRunId||'n/a')}`, String((wf.data as any)?.status||'running'));
        edges.push({ id:`${id}->${wid}`, source:id, target:wid, markerEnd:{type:MarkerType.ArrowClosed}, label:'workflow' });
      }
      const ap = cycleEvents.find((e:any)=>String(e.event).includes('approval') || (e?.data as any)?.actionId);
      if (ap) {
        const aid = `ap_${cn}`;
        addNode(aid, x - 300 < 40 ? x + 300 : x - 300, y, 'Approval', `actionId=${String((ap.data as any)?.actionId||'n/a')} · ${String(ap.event)}`, 'waiting_approval');
        edges.push({ id:`${id}->${aid}`, source:id, target:aid, markerEnd:{type:MarkerType.ArrowClosed}, label:'approval' });
      }
      y += 140;
      if (cn % 3 === 0) { x += 320; y = baseY + 130; }
    }
    const terminal = ['completed','failed','blocked','cancelled'].includes(String(activeAgentRun?.status||''));
    const endId = 'end';
    const endStatus = activeAgentRun?.status || 'pending';
    addNode(endId, baseX, Math.max(y, baseY+130), `Run ${endStatus}`, terminal ? (String((activeAgentRun?.result as any)?.summary || activeAgentRun?.lastError || endStatus).slice(0,120)) : 'In progress / waiting for events', endStatus==='completed'?'succeeded':endStatus);
    edges.push({ id:`${last}->${endId}`, source:last, target:endId, markerEnd:{type:MarkerType.ArrowClosed}, animated: !terminal && !!activeAgentRun });
    return { nodes, edges, shownCount: shown.length, total: evs.length };
  }, [agentEvents, agentCycles, activeAgentRun, agentReplaySeq]);
  const selectedSession = sessions.find(s => s.id === recSessionId) || null;
  const createSession = async (mode:'desktop'|'browser') => {
    setBusy(true); setRecMsg('');
    try {
      const path = mode === 'desktop' ? '/v1/computer/sessions' : '/v1/browser/sessions';
      const r = await api.post<{session:BrowserSessionDto}>(path, { title: mode === 'desktop' ? 'Desktop recording session' : 'Browser recording session' });
      await loadSessions();
      if (r?.session?.id) setRecSessionId(r.session.id);
      setRecMsg(`${mode === 'desktop' ? 'Desktop' : 'Browser'} session created.`);
    } catch(e:any) { setRecMsg(e?.message || `Failed to create ${mode} session`); }
    finally { setBusy(false); }
  };
  const startRecording = async () => {
    if (!selectedSession) { setRecMsg('Select a desktop/browser session first.'); return; }
    setBusy(true); setRecMsg('');
    try {
      const r = await api.post<{recording:WorkflowRecordingDto}>('/v1/workflow-recordings/start', { sessionId: selectedSession.id, mode: selectedSession.mode, name: recName.trim() || undefined });
      setActiveRec(r.recording); setRecMsg(`Recording started (${r.recording.sessionMode}).`);
      await loadRecordings();
    } catch(e:any){ setRecMsg(e?.message || 'Failed to start recording'); } finally { setBusy(false); }
  };
  const stopRecording = async () => {
    if (!activeRec) return; setBusy(true); setRecMsg('');
    try {
      const r = await api.post<{recording:WorkflowRecordingDto}>(`/v1/workflow-recordings/${activeRec.id}/stop`, {});
      setActiveRec(r.recording.status === 'recording' ? r.recording : null);
      setRecMsg(`Recording stopped (${r.recording.status}). Evidence: ${(r.recording.evidence||[]).length}, events: ${(r.recording.events||[]).length}.`);
      await loadRecordings();
    } catch(e:any){ setRecMsg(e?.message || 'Failed to stop recording'); } finally { setBusy(false); }
  };
  const generateDraft = async (rec: WorkflowRecordingDto) => {
    setBusy(true); setRecMsg('');
    try {
      const r = await api.post<{recording:WorkflowRecordingDto; draft:{playbookId:string;version:number;steps:PlaybookStepDto[];name:string}}>('/v1/workflow-recordings/' + rec.id + '/draft', { name: recName.trim() || undefined, save: true });
      setRecMsg(`Draft saved: ${r.draft.playbookId} v${r.draft.version} (${(r.draft.steps||[]).length} steps).`);
      await load(); await loadRecordings();
      if (r.draft.playbookId) {
        const pb = await api.get<{playbook:PlaybookDto}>(`/v1/playbooks/${r.draft.playbookId}`);
        await pick(pb.playbook);
      } else {
        setName(r.draft.name || 'Draft playbook');
        setSteps((r.draft.steps||[]).length ? r.draft.steps : [emptyStep(1)]);
      }
    } catch(e:any){ setRecMsg(e?.message || 'Failed to generate draft'); } finally { setBusy(false); }
  };

  return <div className="stack re-proto" style={{gap:20}}>
    <div className="re-card section-card" style={{padding:'24px 24px 22px'}}>
      <div className="between" style={{gap:16,flexWrap:'wrap',alignItems:'flex-start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:6,minWidth:260,flex:1}}>
          <div className="kicker">Playbooks</div>
          <div style={{fontWeight:800,fontSize:28,letterSpacing:'-.8px',lineHeight:1.1,color:'var(--text)'}}>Repeat good work.</div>
          <div className="small" style={{fontSize:13,lineHeight:1.75,maxWidth:720,color:'var(--muted)'}}>Reusable workflows with visible versions, runs and execution evidence.</div>
        </div>
        <Btn primary disabled={busy} onClick={()=>{ setSel(null); setName(''); setDesc(''); setSteps([emptyStep(1)]); setGraph(null); setSelectedVersion(''); setSelectedNodeId(null); setRuns([]); setActiveRun(null); setRunEvents([]); setBuilderOpen(true); }}>＋ New playbook</Btn>
      </div>
    </div>

    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))',gap:16}}>
      {items.length ? items.map(p => { const count = (p.latest?.steps||[]).length || 0; const ver = p.latestVersion ? `Version ${p.latestVersion}${String(p.latestVersion).includes('.') ? '' : '.0'}` : 'Draft'; const status = String((p.latest as any)?.status || (p.latestVersion ? 'ready' : 'draft')); const tone = (status==='ready'||status==='published'||status==='active') ? 'green' : 'amber';
        return <div key={p.id} className="re-card section-card" style={{padding:22,display:'flex',flexDirection:'column',gap:10,minHeight:220,border: sel?.id===p.id ? '1px solid #cfe3de' : '1px solid var(--line)', background:'var(--surface)', boxShadow:'0 1px 2px rgba(20,20,20,.03)'}}>
          <div className="between" style={{gap:10,alignItems:'flex-start'}}>
            <div style={{fontWeight:800,fontSize:18,letterSpacing:'-.2px',color:'var(--text)',lineHeight:1.25}}>{p.name}</div>
            <span className={`pill ${tone}`} style={{flex:'none'}}>{status==='ready'||status==='published'||status==='active' ? 'Ready' : statusLabel(status)}</span>
          </div>
          <div style={{fontSize:12,lineHeight:1.75,color:'var(--muted)',maxWidth:520}}>{p.description || 'Reusable workflow with tracked runs and evidence.'}</div>
          <div className="row" style={{gap:8,marginTop:6,flexWrap:'wrap'}}><span className="pill">{count} steps</span><span className="pill">{ver}</span></div>
          <div style={{marginTop:'auto',paddingTop:10}}><button className="primary-btn" style={{minWidth:132}} onClick={()=>void pick(p)}>View playbook</button></div>
        </div>;
      }) : <div className="re-card section-card" style={{gridColumn:'1 / -1',padding:28}}>
        <div style={{maxWidth:520}}>
          <div style={{fontWeight:700,fontSize:16,color:'var(--text)'}}>No playbooks yet</div>
          <div className="small" style={{marginTop:6,lineHeight:1.75,color:'var(--muted)'}}>Create a reusable workflow to keep good work moving.</div>
        </div>
      </div>}
    </div>

    {builderOpen && <Card style={{padding:18,display:'flex',flexDirection:'column',gap:12,border:'1px solid #eee9e2',boxShadow:'none'}}>
      <div className="between" style={{gap:10,marginBottom:2}}>
        <div className="row" style={{gap:10,alignItems:'center',flexWrap:'wrap'}}>
          <div style={{fontWeight:700,fontSize:14,color:'var(--text)'}}>Builder</div>
          <span className="pill amber">Work in progress</span>
          <span className="small muted">3 methods: Canvas builder · Autonomous execution · Record demo</span>
        </div>
        <Btn small ghost onClick={()=>setBuilderOpen(false)}>Close builder</Btn>
      </div>
      <div className="small" style={{marginTop:-4,color:'var(--muted)'}}>Choose a method below. Standard playbook cards stay clean; advanced builders open only when needed.</div>
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        <span className="pill green">1. Canvas builder</span>
        <button className={`chip ${agentPanelOpen ? 'active' : ''}`} style={{cursor:'pointer'}} onClick={()=>setAgentPanelOpen(v=>!v)}>{agentPanelOpen ? 'Close autonomous execution' : '2. Autonomous execution (WIP)'}</button>
        <button className={`chip ${recordPanelOpen ? 'active' : ''}`} style={{cursor:'pointer'}} onClick={()=>setRecordPanelOpen(v=>!v)}>{recordPanelOpen ? 'Close record demo' : '3. Record demo (WIP)'}</button>
      </div>
      <div className="between" style={{gap:12,flexWrap:'wrap',alignItems:'flex-start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:4,minWidth:280,flex:1}}>
          <div style={{fontWeight:700,fontSize:18}}>Workflow Builder</div>
          <div className="muted small">Simple canvas: add nodes, connect them, click a node to edit action, then run.</div>
        </div>
        <div className="row" style={{gap:8,flexWrap:'wrap'}}>
          <Btn small ghost onClick={()=>{ setSel(null); setName(''); setDesc(''); setSteps([emptyStep(1)]); setGraph(null); setSelectedVersion(''); setSelectedNodeId(null); setRuns([]); setActiveRun(null); setRunEvents([]); }}>New</Btn>
          {sel && versions.length>0 && <label className="small muted">Version <select className="input" style={{width:150,display:'inline-block'}} value={selectedVersion} onChange={e=>{ const v=Number(e.target.value); if(sel && v) void pickVersion(sel.id,v); }}>{versions.map(v=><option key={v.id} value={v.version}>v{v.version} ({v.status})</option>)}</select></label>}
          {sel ? <Btn primary icon={Save} disabled={busy} onClick={()=>void saveGraphAsDraft()}>Save draft</Btn> : <Btn primary icon={Save} disabled={busy} onClick={()=>void saveNew()}>Create playbook</Btn>}
          {sel && selectedVersion && <Btn small ghost icon={Upload} disabled={busy} onClick={()=>void publishVersion()}>Publish</Btn>}
          {sel && <Btn icon={Play} disabled={busy || !(selectedVersion || sel.latestVersion)} onClick={()=>void runPlaybook()}>Run</Btn>}
        </div>
      </div>
      <ErrorNotice error={err} />
      <div className="row" style={{gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
        <div style={{minWidth:220,flex:'1 1 220px'}}><Field label="Playbook name" value={name} onChange={(e:any)=>setName(e.target.value)} placeholder="e.g. Open app and report" /></div>
        <div style={{minWidth:260,flex:'2 1 320px'}}><Field label="Description" value={desc} onChange={(e:any)=>setDesc(e.target.value)} placeholder="What this workflow does" /></div>
        {sel && <label className="small muted" style={{minWidth:220}}>Run session
          <select className="input" value={runSessionId} onChange={e=>setRunSessionId(e.target.value)}><option value="">No session (API-only)</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.mode} · {s.title || s.id} · {s.status}</option>)}</select>
        </label>}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'260px minmax(0,1fr) 340px',gap:12,alignItems:'stretch'}}>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:10,display:'flex',flexDirection:'column',gap:8,minHeight:520,overflow:'auto'}}>
          <div className="label">Saved playbooks</div>
          {items.length ? items.map(p => <div key={p.id} className="list-row" role="button" tabIndex={0} style={{width:'100%',textAlign:'left',background:sel?.id===p.id?'var(--accent-soft)':'transparent',border:'1px solid var(--line)',borderRadius:10,padding:10,cursor:'pointer',display:'flex',gap:8,alignItems:'center'}} onClick={()=>void pick(p)} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); void pick(p); } }}>
            <div style={{flex:1,minWidth:0}}><div style={{fontWeight:600,fontSize:13}}>{p.name}</div><div className="small muted">{p.latestVersion ? `v${p.latestVersion}` : 'no version'} · {(p.latest?.steps||[]).length || 0} steps · {(p.provenance?.origin || p.metadata?.origin || 'unknown')}</div></div>
            <Btn small ghost icon={Trash2} onClick={(e:any)=>{ e.stopPropagation(); void remove(p.id); }}> </Btn>
          </div>) : <Empty icon={Plus} title="No playbooks yet" detail="Create one, then add nodes on canvas." />}
        </div>

        <div style={{border:'1px solid var(--line)',borderRadius:12,overflow:'hidden',minHeight:520,display:'flex',flexDirection:'column',background:'var(--bg,#fff)'}}>
          <div className="between" style={{padding:'10px 12px',borderBottom:'1px solid var(--line)',gap:8,flexWrap:'wrap'}}>
            <div>
              <div style={{fontWeight:600}}>Canvas (step-by-step)</div>
              <div className="small muted">Drag nodes. Connect = next step/dependency. Click a node to edit.</div>
            </div>
            <div className="row" style={{gap:8,flexWrap:'wrap'}}>
              <Btn small icon={Plus} onClick={addNode}>Add node</Btn>
              {selectedNodeId && <Btn small ghost icon={Trash2} disabled={busy} onClick={removeSelectedNode}>Remove node</Btn>}
              <Btn small ghost icon={Maximize2} onClick={()=>setFlowExpanded(true)}>Expand</Btn>
            </div>
          </div>
          <div style={{flex:1,minHeight:460}}>
            <ReactFlow nodes={rfNodes} edges={rfEdges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} fitView onNodeClick={(_,node)=>setSelectedNodeId(String(node.id))} onPaneClick={()=>setSelectedNodeId(null)}>
              <MiniMap />
              <Controls />
              <Background />
            </ReactFlow>
          </div>
        </div>

        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:12,display:'flex',flexDirection:'column',gap:10,minHeight:520,overflow:'auto'}}>
          <div style={{fontWeight:600}}>Node editor</div>
          {!selectedNodeId && <div className="small muted" style={{lineHeight:1.6}}>Click a node on the canvas to edit it.<br/><br/><b>Quick steps</b><br/>1. Add node<br/>2. Set kind + title + action<br/>3. Connect nodes in order<br/>4. Save draft / Create playbook<br/>5. Run</div>}
          {selectedNodeId && <>
            <div className="small muted">Step node: <b>{String(selectedNodeId)}</b></div>
            <div className="small muted">Status: <b style={{color:statusColor(String((selectedStepState as any)?.status || (selectedNode as any)?.data?.status || 'pending'))}}>{statusLabel(String((selectedStepState as any)?.status || (selectedNode as any)?.data?.status || 'pending'))}</b>{(selectedStepState as any)?.attempt ? ` · attempt ${(selectedStepState as any).attempt}` : ''}{activeRun?.currentStepId===selectedNodeId ? ' · current' : ''}</div>
            {((selectedStepState as any)?.startedAt || (selectedStepState as any)?.finishedAt || (selectedStepState as any)?.actionId) && <div className="small muted">{(selectedStepState as any)?.startedAt ? `Started: ${new Date(String((selectedStepState as any).startedAt)).toLocaleString()}` : ''}{(selectedStepState as any)?.finishedAt ? ` · Finished: ${new Date(String((selectedStepState as any).finishedAt)).toLocaleString()}` : ''}{(selectedStepState as any)?.actionId ? ` · approval action ${(selectedStepState as any).actionId}` : ''}</div>}
            {activeRun && <div className="small muted">Run evidence is read-only. Editing graph saves playbook definition only.</div>}
            {selectedStep ? (() => { const kindInfo = KIND_INFO[selectedStep.kind] || {label:selectedStep.kind, does:'', needs:'', actions:[] as any[]}; const selectedActionValue = String((selectedStep.inputs as any)?.action || (selectedStep.inputs as any)?.tool || ''); const actionMeta = kindInfo.actions.find((a:any)=>a.value===selectedActionValue); return <>
              <label className="small muted">Kind<select className="input" aria-label="Selected step kind" value={selectedStep.kind} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{kind:e.target.value as any}); }}>{kinds.map(k=><option key={k} value={k}>{(KIND_INFO[k]?.label)||k}</option>)}</select></label>
              <div className="small" style={{padding:'8px 10px',border:'1px solid var(--line)',borderRadius:8,background:'var(--bg-2)',lineHeight:1.6}}>
                <div><b>What it does:</b> {kindInfo.does}</div>
                <div style={{marginTop:4}}><b>Needs:</b> {kindInfo.needs}</div>
              </div>
              <label className="small muted">Title<input className="input" aria-label="Selected step title" value={selectedStep.title} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{title:e.target.value}); }} placeholder="Step title" /></label>
              {(kindInfo.actions.length > 0) && <label className="small muted">{selectedStep.kind==='api' ? 'Tool (pick one)' : 'Action (pick one)'}<select className="input" value={selectedActionValue} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx<0) return; const v=e.target.value; if (selectedStep.kind==='api') { const meta = kindInfo.actions.find((a:any)=>a.value===v); const defInput:any = v==='list_goals'||v==='skills_list'||v==='open_screen' ? {} : v==='create_goal' ? {title:''} : v==='list_tasks' ? {} : v==='read_email' ? {id:''} : v==='search_email' ? {q:''} : v==='draft_email' ? {to:[],subject:'',body:''} : v==='remember' ? {key:'',value:''} : v==='skill_view' ? {name:''} : v==='track_website' ? {url:''} : v==='propose_event' ? {title:'',start:'',end:''} : {}; setStep(idx,{inputs:{...(selectedStep.inputs||{}), tool:v, input:(selectedStep.inputs as any)?.input ?? defInput}} as any); } else if (selectedStep.kind==='condition') { setStep(idx,{inputs:{...(selectedStep.inputs||{}), expression:v}} as any); } else { setStep(idx,{inputs:{...(selectedStep.inputs||{}), action:v}} as any); } }}>
                <option value="">Select {selectedStep.kind==='api' ? 'tool' : 'action'}...</option>
                {kindInfo.actions.map((a:any)=><option key={a.value} value={a.value}>{a.label} — {a.hint}</option>)}
              </select></label>}
              {actionMeta && <div className="small muted" style={{marginTop:-4}}>Selected: <b>{actionMeta.label}</b> — {actionMeta.hint}</div>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && <label className="small muted">URL / target<input className="input" value={String((selectedStep.inputs as any)?.url || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), url:e.target.value}} as any); }} placeholder="https://..." /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='click') && <div className="row" style={{gap:8}}><label className="small muted" style={{flex:1}}>X<input className="input" value={String((selectedStep.inputs as any)?.x ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), x: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="x" /></label><label className="small muted" style={{flex:1}}>Y<input className="input" value={String((selectedStep.inputs as any)?.y ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), y: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="y" /></label></div>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='type') && <label className="small muted">Text to type<input className="input" value={String((selectedStep.inputs as any)?.text || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), text:e.target.value}} as any); }} placeholder="text" /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='key') && <label className="small muted">Key<input className="input" value={String((selectedStep.inputs as any)?.key || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), key:e.target.value}} as any); }} placeholder="Enter / Tab / Control+A" /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='wait') && <label className="small muted">Wait ms<input className="input" value={String((selectedStep.inputs as any)?.ms ?? (selectedStep.inputs as any)?.seconds ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), ms: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="1000" /></label>}
              {selectedStep.kind==='api' && <label className="small muted">Tool input JSON<textarea className="input" rows={4} value={JSON.stringify((selectedStep.inputs as any)?.input ?? {}, null, 2)} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) { try { const val=JSON.parse(e.target.value||'{}'); setStep(idx,{inputs:{...(selectedStep.inputs||{}), input:val}} as any); setErr(''); } catch { /* keep typing */ } } }} /></label>}
              {selectedStep.kind==='condition' && <label className="small muted">Expression<input className="input" value={String((selectedStep.inputs as any)?.expression || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), expression:e.target.value}} as any); }} placeholder="true" /></label>}
              {selectedStep.kind==='approval' && <label className="small muted">Approval reason<input className="input" value={String((selectedStep.inputs as any)?.reason || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), reason:e.target.value}, requiresApproval:true} as any); }} placeholder="Why approval is needed" /></label>}
              <details><summary className="small muted">Advanced JSON (inputs)</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(selectedStep.inputs || {}, null, 2)}</pre></details>
            </> })() : <div className="small muted">This node has no step config yet. Add node again.</div>}
            {selectedStepState?.error && <div className="small" style={{color:'var(--danger)'}}>Error: {String(selectedStepState.error)}</div>}
            {selectedStepState?.output && <details open><summary className="small muted">Last run output</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(selectedStepState.output, null, 2).slice(0,2000)}</pre></details>}
            <div style={{border:'1px solid var(--line)',borderRadius:10,padding:10,display:'flex',flexDirection:'column',gap:8}}>
              <div className="between" style={{gap:8,flexWrap:'wrap'}}><div style={{fontWeight:600,fontSize:12}}>Evidence / replay</div><div className="row" style={{gap:6,flexWrap:'wrap'}}><Btn small ghost disabled={replayItems.length<2} onClick={()=>setReplaying(r=>!r)}>{replaying ? 'Pause' : 'Play'}</Btn><Btn small ghost disabled={!replayItems.length} onClick={()=>setReplayIdx(i=> (i<=0 ? Math.max(replayItems.length-1,0) : i-1))}>Prev</Btn><Btn small ghost disabled={!replayItems.length} onClick={()=>setReplayIdx(i=> (replayItems.length ? (i+1)%replayItems.length : 0))}>Next</Btn></div></div>
              {replayItems.length ? (() => { const cur = replayItems[Math.min(replayIdx, replayItems.length-1)]; return <div style={{display:'flex',flexDirection:'column',gap:6}}>
                <div className="small muted">{cur.label} · {Math.min(replayIdx+1, replayItems.length)}/{replayItems.length}</div>
                {cur.isImg && <img src={String(cur.href)} alt={cur.label} style={{width:'100%',maxHeight:220,objectFit:'contain',borderRadius:8,border:'1px solid var(--line)',background:'#00000010'}} />}
                {cur.isVid && <video src={String(cur.href)} controls style={{width:'100%',maxHeight:220,borderRadius:8,border:'1px solid var(--line)',background:'#000'}} />}
                {!cur.isImg && !cur.isVid && <a className="small" href={String(cur.href)} target="_blank" rel="noreferrer">Open evidence</a>}
              </div>; })() : <div className="small muted">No visual evidence for this node.</div>}
            </div>
          </>}
        </div>
      </div>
    </Card>}

    {flowExpanded && <div style={{position:'fixed',inset:16,zIndex:1200,background:'var(--surface)',border:'1px solid var(--line)',borderRadius:14,boxShadow:'0 20px 60px rgba(0,0,0,.25)',display:'flex',flexDirection:'column',padding:12,gap:10}}>
      <div className="between" style={{gap:8,flexWrap:'wrap'}}>
        <div><div style={{fontWeight:700}}>Flow editor (full canvas)</div><div className="small muted">{name || sel?.name || 'Playbook'} · {selectedVersion ? `v${selectedVersion}` : 'draft'} · Click a node to edit its action</div></div>
        <div className="row" style={{gap:8,flexWrap:'wrap'}}>
          <Btn small icon={Plus} onClick={addNode}>Add node</Btn>
          {selectedNodeId && <Btn small ghost icon={Trash2} disabled={busy} onClick={removeSelectedNode}>Remove selected node</Btn>}
          {sel && <Btn small primary icon={Save} disabled={busy} onClick={()=>void saveGraphAsDraft()}>Save draft</Btn>}
          <Btn small ghost icon={Minimize2} onClick={()=>setFlowExpanded(false)}>Close</Btn>
        </div>
      </div>
      <div style={{flex:1,minHeight:0,display:'grid',gridTemplateColumns:'minmax(0,1fr) 360px',gap:12}}>
        <div style={{border:'1px solid var(--line)',borderRadius:12,overflow:'hidden',minHeight:520}}>
          <ReactFlow nodes={rfNodes} edges={rfEdges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} fitView onNodeClick={(_,node)=>setSelectedNodeId(String(node.id))} onPaneClick={()=>setSelectedNodeId(null)}>
            <MiniMap />
            <Controls />
            <Background />
          </ReactFlow>
        </div>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:12,display:'flex',flexDirection:'column',gap:10,overflow:'auto',minHeight:0}}>
          <div style={{fontWeight:600}}>Edit selected node</div>
          {!selectedNodeId && <div className="small muted" style={{lineHeight:1.7}}>Click any node on the canvas to edit it.<br/><br/><b>Simple steps</b><br/>1. Add node<br/>2. Click node<br/>3. Choose kind + fill action<br/>4. Connect nodes (order)<br/>5. Save draft / Run</div>}
          {selectedNodeId && <>
            <div className="small muted">Node: <b>{String(selectedNodeId)}</b></div>
            <div className="small muted">Status: {(selectedStepState as any)?.status || (selectedNode as any)?.data?.status || 'pending'}{selectedStepState?.attempt ? ` · attempt ${selectedStepState.attempt}` : ''}</div>
            {selectedStep ? (() => { const kindInfo = KIND_INFO[selectedStep.kind] || {label:selectedStep.kind, does:'', needs:'', actions:[] as any[]}; const selectedActionValue = String((selectedStep.inputs as any)?.action || (selectedStep.inputs as any)?.tool || ''); const actionMeta = kindInfo.actions.find((a:any)=>a.value===selectedActionValue); return <>
              <label className="small muted">Kind<select className="input" value={selectedStep.kind} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{kind:e.target.value as any}); }}>{kinds.map(k=><option key={k} value={k}>{(KIND_INFO[k]?.label)||k}</option>)}</select></label>
              <div className="small" style={{padding:'8px 10px',border:'1px solid var(--line)',borderRadius:8,background:'var(--bg-2)',lineHeight:1.6}}><div><b>What it does:</b> {kindInfo.does}</div><div style={{marginTop:4}}><b>Needs:</b> {kindInfo.needs}</div></div>
              <label className="small muted">Title<input className="input" value={selectedStep.title} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{title:e.target.value}); }} placeholder="Step title" /></label>
              {(kindInfo.actions.length > 0) && <label className="small muted">{selectedStep.kind==='api' ? 'Tool (pick one)' : 'Action (pick one)'}<select className="input" value={selectedActionValue} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx<0) return; const v=e.target.value; if (selectedStep.kind==='api') { const defInput:any = v==='list_goals'||v==='skills_list'||v==='open_screen' ? {} : v==='create_goal' ? {title:''} : v==='list_tasks' ? {} : v==='read_email' ? {id:''} : v==='search_email' ? {q:''} : v==='draft_email' ? {to:[],subject:'',body:''} : v==='remember' ? {key:'',value:''} : v==='skill_view' ? {name:''} : v==='track_website' ? {url:''} : v==='propose_event' ? {title:'',start:'',end:''} : {}; setStep(idx,{inputs:{...(selectedStep.inputs||{}), tool:v, input:(selectedStep.inputs as any)?.input ?? defInput}} as any); } else if (selectedStep.kind==='condition') { setStep(idx,{inputs:{...(selectedStep.inputs||{}), expression:v}} as any); } else { setStep(idx,{inputs:{...(selectedStep.inputs||{}), action:v}} as any); } }}><option value="">Select...</option>{kindInfo.actions.map((a:any)=><option key={a.value} value={a.value}>{a.label} — {a.hint}</option>)}</select></label>}
              {actionMeta && <div className="small muted" style={{marginTop:-4}}>Selected: <b>{actionMeta.label}</b> — {actionMeta.hint}</div>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && <label className="small muted">URL / target<input className="input" value={String((selectedStep.inputs as any)?.url || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), url:e.target.value}} as any); }} placeholder="https://..." /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='click') && <div className="row" style={{gap:8}}><label className="small muted" style={{flex:1}}>X<input className="input" value={String((selectedStep.inputs as any)?.x ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), x: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="x" /></label><label className="small muted" style={{flex:1}}>Y<input className="input" value={String((selectedStep.inputs as any)?.y ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), y: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="y" /></label></div>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='type') && <label className="small muted">Text to type<input className="input" value={String((selectedStep.inputs as any)?.text || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), text:e.target.value}} as any); }} placeholder="text" /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='key') && <label className="small muted">Key<input className="input" value={String((selectedStep.inputs as any)?.key || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), key:e.target.value}} as any); }} placeholder="Enter / Tab / Control+A" /></label>}
              {(selectedStep.kind==='browser' || selectedStep.kind==='desktop') && (selectedActionValue==='wait') && <label className="small muted">Wait ms<input className="input" value={String((selectedStep.inputs as any)?.ms ?? (selectedStep.inputs as any)?.seconds ?? '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), ms: e.target.value===''?undefined:Number(e.target.value)}} as any); }} placeholder="1000" /></label>}
              {selectedStep.kind==='api' && <label className="small muted">Tool input JSON<textarea className="input" rows={4} value={JSON.stringify((selectedStep.inputs as any)?.input ?? {}, null, 2)} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) { try { const val=JSON.parse(e.target.value||'{}'); setStep(idx,{inputs:{...(selectedStep.inputs||{}), input:val}} as any); setErr(''); } catch {} } }} /></label>}
              {selectedStep.kind==='condition' && <label className="small muted">Expression<input className="input" value={String((selectedStep.inputs as any)?.expression || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), expression:e.target.value}} as any); }} placeholder="true" /></label>}
              {selectedStep.kind==='approval' && <label className="small muted">Approval reason<input className="input" value={String((selectedStep.inputs as any)?.reason || '')} onChange={e=>{ const idx=steps.findIndex(x=>x.id===selectedNodeId); if(idx>=0) setStep(idx,{inputs:{...(selectedStep.inputs||{}), reason:e.target.value}, requiresApproval:true} as any); }} placeholder="Why approval is needed" /></label>}
              <details><summary className="small muted">Advanced JSON (inputs)</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(selectedStep.inputs || {}, null, 2)}</pre></details>
            </> })() : <div className="small muted">No step config found for this node.</div>}
            {selectedStepState?.error && <div className="small" style={{color:'var(--danger)'}}>Error: {String(selectedStepState.error)}</div>}
            {selectedStepState?.output && <details open><summary className="small muted">Last run output</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(selectedStepState.output, null, 2).slice(0,2000)}</pre></details>}
          </>}
        </div>
      </div>
    </div>}

    {sel && <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div className="between" style={{gap:8,flexWrap:'wrap'}}><div style={{fontWeight:700}}>Runs</div><div className="row" style={{gap:8}}><Btn small ghost icon={RefreshCw} disabled={busy} onClick={()=>{ void loadRuns(sel.id); if(selectedVersion) void loadGraph(sel.id, Number(selectedVersion)); void loadVersions(sel.id, Number(selectedVersion)||undefined); void loadWorkspaceRuns(); }}>Refresh</Btn></div></div>
      <div style={{border:'1px solid var(--line)',borderRadius:12,padding:10,display:'flex',flexDirection:'column',gap:8}}>
        <div className="between" style={{gap:8,flexWrap:'wrap'}}>
          <div><div className="label">Unified execution workspace (read model)</div><div className="small muted">Agent runs + workflow runs. Distinct IDs/events; linked refs shown.</div></div>
          <div className="row" style={{gap:6,flexWrap:'wrap'}}>
            {(['all','agent','workflow','linked'] as const).map(f => <Btn key={f} small ghost={workspaceFilter!==f} onClick={()=>setWorkspaceFilter(f)}>{f}</Btn>)}
          </div>
        </div>
        <div style={{display:'flex',gap:8,overflowX:'auto',paddingBottom:4}}>
          {workspaceItems.filter((it:any)=> workspaceFilter==='all' ? true : workspaceFilter==='linked' ? !!(it.linkedAgentRunId||it.linkedWorkflowRunId) : workspaceFilter==='agent' ? it.kind==='agent_run' : it.kind==='workflow_run').slice(0,20).map((it:any) => {
            const linked = it.linkedAgentRunId || it.linkedWorkflowRunId;
            return <div key={`${it.kind}-${it.id}`} role="button" tabIndex={0} style={{minWidth:260,border:'1px solid var(--line)',borderRadius:10,padding:8,cursor:'pointer',background:(activeRun?.id===it.id||activeAgentRun?.id===it.id)?'var(--accent-soft)':'transparent'}} onClick={()=>{ if(it.kind==='workflow_run') { setExecKind('workflow'); void openWorkflowRunById(it.id); } else { setExecKind('agent'); void loadAgentRun(it.id); } }} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); if(it.kind==='workflow_run') { setExecKind('workflow'); void openWorkflowRunById(it.id); } else { setExecKind('agent'); void loadAgentRun(it.id); } } }}>
              <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:600,fontSize:12}}>{it.kind==='agent_run'?'Agent':'Workflow'} · {String(it.id).slice(0,16)}</div>{pill(it.status==='succeeded'||it.status==='completed'?'good':it.status==='failed'?'bad':(it.status||'').includes('waiting')||it.status==='blocked'?'warn':'neutral', it.status)}</div>
              <div className="small muted" style={{marginTop:4}}>{String(it.title||'').slice(0,70)}</div>
              <div className="small muted">{it.source ? `source ${it.source} · ` : ''}{linked ? `linked ${String(linked).slice(0,14)}` : 'no link'} · {new Date(it.updatedAt||it.createdAt).toLocaleString()}</div>
            </div>;
          })}
          {!workspaceItems.length && <div className="small muted">No execution runs yet.</div>}
        </div>
      </div>
      <div className="two-col" style={{alignItems:'start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:8}}>
          <div className="label">Run history</div>
          {runs.length ? runs.map(r => <div key={r.id} className="list-row" role="button" tabIndex={0} style={{padding:10,border:'1px solid var(--line)',borderRadius:10,cursor:'pointer',background:activeRun?.id===r.id?'var(--accent-soft)':'transparent'}} onClick={()=>{ setExecKind('workflow'); setSelectedWorkflowRunId(r.id); void loadRun(r.id); watchRun(r.id); if (sel?.id && r.playbookVersion) { setSelectedVersion(r.playbookVersion); void loadGraph(sel.id, r.playbookVersion); } }} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); setExecKind('workflow'); setSelectedWorkflowRunId(r.id); void loadRun(r.id); watchRun(r.id); if (sel?.id && r.playbookVersion) { setSelectedVersion(r.playbookVersion); void loadGraph(sel.id, r.playbookVersion); } } }}>
            <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:600}}>{r.id}</div>{pill(r.status==='succeeded'?'good':r.status==='failed'?'bad':r.status==='waiting_approval'?'warn':'neutral', r.status)}</div>
            <div className="small muted">v{r.playbookVersion} · {String((r as any).source || r.trigger || 'manual')} · {new Date(r.createdAt).toLocaleString()}</div>
          </div>) : <div className="small muted">No runs yet.</div>}
        </div>
        <div>
          {activeRun ? <div style={{border:'1px solid var(--line)',borderRadius:12,padding:12,display:'flex',flexDirection:'column',gap:8}}>
            <div className="between" style={{gap:8,flexWrap:'wrap'}}><div style={{fontWeight:600}}>Run timeline</div><div className="row" style={{gap:8,flexWrap:'wrap'}}>{pill(activeRun.status==='succeeded'?'good':activeRun.status==='failed'?'bad':activeRun.status==='waiting_approval'?'warn':'neutral', activeRun.status)}{activeRun.status==='succeeded' && <Btn small icon={Save} disabled={busy} onClick={()=>void saveRunAsPlaybook()}>Save as playbook</Btn>}{activeRun.status==='failed' && <Btn small icon={Wand2} disabled={busy} onClick={()=>void suggestFix()}>Suggest fix (draft)</Btn>}{(activeRun.status==='running'||activeRun.status==='queued'||activeRun.status==='waiting_approval') && <Btn small ghost icon={Square} disabled={busy} onClick={()=>void cancelRun()}>Cancel</Btn>}</div></div>
            <div className="small muted">Run: {activeRun.id}{activeRun.error ? ` · ${activeRun.error}` : ''}</div>
            {(() => { const linked = String((activeRun as any)?.linkedAgentRunId || (activeRun as any)?.input?.parentAgentRunId || (activeRun as any)?.input?.metadata?.parentAgentRunId || ''); return linked ? <div className="small muted">Linked agent run: <button className="link-btn" style={{padding:0}} onClick={()=>void loadAgentRun(linked)}>{linked}</button></div> : null; })()}
            {(() => { const stepStates = ((activeRun.stepRuns||activeRun.stepStates||[]) as any[]); const total = stepStates.length; const done = stepStates.filter((s:any)=>['succeeded','failed','skipped','cancelled'].includes(String(s.status))).length; const cur = activeRun.currentStepId ? stepStates.find((s:any)=>(s.stepId||s.id)===activeRun.currentStepId) : stepStates.find((s:any)=>['running','waiting_approval','blocked'].includes(String(s.status))); return <div className="small muted">Progress: {done}/{total} complete{cur ? ` · Current: ${String(cur.title||cur.stepId||cur.id||'step')} (${statusLabel(String(cur.status||'pending'))})` : ''} · node status overlay is read-only</div>; })()}
            <div style={{display:'flex',gap:8,overflowX:'auto',padding:'4px 0'}}>{((activeRun.stepRuns||activeRun.stepStates||[]) as any[]).map((s:any,i:number)=>{ const color=statusColor(s.status); const sid=s.stepId||s.id; const current = activeRun.currentStepId===sid || ['running','waiting_approval','blocked'].includes(String(s.status)); return <button key={sid||i} onClick={()=>{ setSelectedNodeId(String(sid)); }} style={{minWidth:150,border:`2px solid ${color}`,borderRadius:10,padding:8,background: current ? 'var(--accent-soft)' : 'var(--bg-2)', textAlign:'left', cursor:'pointer'}}><div className="small muted">{i+1}. {s.kind}</div><div style={{fontWeight:600,fontSize:12}}>{s.title||sid}</div><div className="small" style={{color}}>{statusLabel(String(s.status))}</div></button>; })}</div>
            {((activeRun.stepRuns||activeRun.stepStates||[]) as any[]).map((s:any)=>{ const sid=s.stepId||s.id; const current = activeRun.currentStepId===sid; return <div key={sid} style={{padding:'8px 0',borderTop:'1px solid var(--line)', background: selectedNodeId===sid ? 'var(--accent-soft)' : 'transparent', borderRadius:8}}>
              <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><button className="link-btn" style={{padding:0,textAlign:'left'}} onClick={()=>setSelectedNodeId(String(sid))}><span style={{fontWeight:600}}>{s.title}</span> <span className="small muted">({s.kind})</span>{current ? <span className="small muted"> · current</span> : ''}</button>{pill(s.status==='succeeded'?'good':s.status==='failed'?'bad':(s.status==='waiting_approval'||s.status==='blocked')?'warn':'neutral', statusLabel(String(s.status)))}</div>
              {s.error && <div className="small" style={{color:'var(--danger)'}}>{s.error}</div>}
              {s.actionId && <div className="small muted">Approval action: {String(s.actionId)}</div>}
              {s.output && <details><summary className="small muted">Output / evidence</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(s.output,null,2).slice(0,1200)}</pre></details>}
            </div>; })}
            {runEvents.length > 0 && <details><summary className="small muted">Live events ({runEvents.length})</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap',maxHeight:180,overflow:'auto'}}>{runEvents.map((e:any)=>`${e.seq} ${e.event}${e.stepId?` [${e.stepId}]`:''}`).join('\n')}</pre></details>}
          </div> : <div className="small muted">Select a run to see step timeline.</div>}
        </div>
      </div>
    </Card>}


    {agentPanelOpen && <Card style={{padding:18,display:'flex',flexDirection:'column',gap:12,border:'1px solid #eee9e2',boxShadow:'none'}}>
      <div className="between" style={{gap:12,flexWrap:'wrap',alignItems:'flex-start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:4,minWidth:280,flex:1}}>
          <div className="row" style={{gap:10,alignItems:'center'}}><div style={{fontWeight:700,fontSize:15,color:'var(--text)'}}>Autonomous execution (read-only)</div><span className="pill amber">Work in progress</span></div>
          <div className="muted small">Live view rendered from persisted backend agent-run events/cycles. No actions are executed from this graph.</div>
        </div>
        <Btn small ghost onClick={()=>setAgentPanelOpen(false)}>Close</Btn>
        <div className="row" style={{gap:8,flexWrap:'wrap'}}>
          <div className="row" style={{gap:6,flexWrap:'wrap',alignItems:'center'}}>
            <span className="small muted">View</span>
            <Btn small ghost={execKind!=='agent'} onClick={()=>setExecKind('agent')}>Agent Run</Btn>
            <Btn small ghost={execKind!=='workflow'} onClick={()=>setExecKind('workflow')}>Workflow Run</Btn>
          </div>
          <Btn small ghost icon={RefreshCw} disabled={agentBusy} onClick={()=>{ void loadAgentRuns(); void loadWorkspaceRuns(); if(activeAgentRun?.id) void loadAgentRun(activeAgentRun.id); if(activeRun?.id) void loadRun(activeRun.id); }}>Refresh</Btn>
          <Btn small ghost onClick={()=>setAgentExpanded(v=>!v)}>{agentExpanded ? 'Compact view' : 'Expand view'}</Btn>
          {execKind==='agent' && activeAgentRun && !['completed','failed','blocked','cancelled'].includes(activeAgentRun.status) && <Btn small ghost icon={Square} disabled={agentBusy} onClick={()=>void cancelAgentRun()}>Cancel run</Btn>}
          {execKind==='agent' && activeAgentRun && <Btn small ghost icon={Trash2} disabled={agentBusy} onClick={async()=>{ if(!window.confirm('Delete this agent run?')) return; setAgentBusy(true); try { await api.delete(`/v1/agent/runs/${activeAgentRun.id}`); setActiveAgentRun(null); setAgentCycles([]); setAgentEvents([]); await loadAgentRuns(); await loadWorkspaceRuns(); } catch(e:any){ setErr(e?.message||'Failed to delete agent run'); } finally { setAgentBusy(false); } }}>Delete run</Btn>}
          {execKind==='agent' && <Btn icon={Play} disabled={agentBusy || !agentObjective.trim()} onClick={()=>void startAgentRun()}>Start autonomous run</Btn>}
        </div>
      </div>
      <div className="row" style={{gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
        <div style={{minWidth:280,flex:'1 1 420px'}}><Field label="Objective (explicit)" value={agentObjective} onChange={(e:any)=>setAgentObjective(e.target.value)} placeholder="e.g. List my tasks and summarize what needs attention" /></div>
        <div className="small muted" style={{paddingBottom:8}}>Mode: autonomous (read-only safe tools). Uses existing agent runtime + approval policy; no React Flow execution.</div>
      </div>
      <div style={{display:'grid',gridTemplateColumns: agentExpanded ? 'minmax(0,1fr)' : '260px minmax(0,1fr) 360px',gap:12,alignItems:'stretch'}}>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:10,display:'flex',flexDirection:'column',gap:8,minHeight: agentExpanded ? 180 : 420,maxHeight: agentExpanded ? 260 : undefined,overflow:'auto'}}>
          <div className="label">{execKind==='agent' ? 'Agent runs' : 'Workflow runs'}</div>
          {execKind==='agent' ? (agentRuns.length ? agentRuns.map(r => <div key={r.id} className="list-row" role="button" tabIndex={0} style={{padding:10,border:'1px solid var(--line)',borderRadius:10,cursor:'pointer',background:activeAgentRun?.id===r.id?'var(--accent-soft)':'transparent'}} onClick={()=>{ setExecKind('agent'); void loadAgentRun(r.id); }} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); setExecKind('agent'); void loadAgentRun(r.id); } }}>
            <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:600,fontSize:12}}>{r.id.slice(0,18)}</div>{pill(r.status==='completed'?'good':r.status==='failed'?'bad':(r.status==='blocked'||r.status==='waiting_approval'||r.status==='waiting_input')?'warn':r.status==='running'?'neutral':'neutral', r.status)}</div>
            <div className="small muted" style={{marginTop:4}}>{String(r.objective||'').slice(0,70)}</div>
            <div className="small muted">cycles {r.currentCycle}/{r.maxCycles} · tools {r.toolCalls}/{r.maxToolCalls}{(r as any).linkedWorkflowRunId ? ` · wf ${(String((r as any).linkedWorkflowRunId)).slice(0,10)}` : ''}</div>
          </div>) : <Empty icon={Play} title="No agent runs" detail="Start an autonomous run to see persisted execution." />)
          : ((workspaceItems.filter((it:any)=>it.kind==='workflow_run').length ? workspaceItems.filter((it:any)=>it.kind==='workflow_run').slice(0,30).map((it:any) => {
            const linked = it.linkedAgentRunId;
            return <div key={`wf-${it.id}`} className="list-row" role="button" tabIndex={0} style={{padding:10,border:'1px solid var(--line)',borderRadius:10,cursor:'pointer',background:selectedWorkflowRunId===it.id||activeRun?.id===it.id?'var(--accent-soft)':'transparent'}} onClick={()=>{ setExecKind('workflow'); void openWorkflowRunById(it.id); }} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); setExecKind('workflow'); void openWorkflowRunById(it.id); } }}>
              <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:600,fontSize:12}}>{String(it.id).slice(0,18)}</div>{pill(it.status==='succeeded'||it.status==='completed'?'good':it.status==='failed'?'bad':(it.status||'').includes('waiting')||it.status==='blocked'?'warn':'neutral', it.status)}</div>
              <div className="small muted" style={{marginTop:4}}>{String(it.title||'Workflow run').slice(0,70)}</div>
              <div className="small muted">{it.source ? `source ${it.source} · ` : ''}{linked ? `linked agent ${String(linked).slice(0,10)}` : 'no linked agent'} · v{String(it.playbookVersion||'?')}</div>
            </div>;
          }) : <Empty icon={GitBranch} title="No workflow runs" detail="Run a Playbook to see workflow execution here (graph rendering in AEX-S3)." />))}
        </div>
        <div style={{border:'1px solid var(--line)',borderRadius:12,overflow:'hidden',minHeight: agentExpanded ? 620 : 420,display:'flex',flexDirection:'column',background:'var(--bg,#fff)'}}>
          <div className="between" style={{padding:'10px 12px',borderBottom:'1px solid var(--line)',gap:8,flexWrap:'wrap'}}>
            <div>
              <div style={{fontWeight:600}}>{execKind==='agent' ? 'Execution graph (from events)' : 'Workflow execution (selection foundation)'}</div>
              <div className="small muted">{execKind==='agent'
                ? `${activeAgentRun ? `${activeAgentRun.id} · ${activeAgentRun.status}` : 'Select a run'} · showing ${agentGraph.shownCount}/${agentGraph.total} events`
                : (activeRun ? `${activeRun.id} · ${activeRun.status} · playbook ${activeRun.playbookId} v${activeRun.playbookVersion}` : 'Select a workflow run')}</div>
            </div>
            <div className="row" style={{gap:8,alignItems:'center',flexWrap:'wrap'}}>
              {execKind==='agent' && <><label className="small muted">Replay <input type="range" min={0} max={Math.max(agentEvents.length,0)} value={agentReplaySeq || agentEvents.length} onChange={e=>setAgentReplaySeq(Number(e.target.value)||0)} style={{width:140}} /></label>
              <Btn small ghost onClick={()=>setAgentReplaySeq(agentEvents.length)}>Live</Btn></>}
              {execKind==='workflow' && activeRun && <Btn small ghost onClick={()=>{ void loadRun(activeRun.id); void loadWorkspaceRuns(); }}>Refresh run</Btn>}
            </div>
          </div>
          <div style={{flex:1,minHeight: agentExpanded ? 560 : 360}}>
            {execKind==='agent' ? (
              <ReactFlow nodes={agentGraph.nodes as any} edges={agentGraph.edges as any} fitView nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} zoomOnDoubleClick={false}>
                <MiniMap />
                <Controls />
                <Background />
              </ReactFlow>
            ) : (
              <div style={{display:'flex',flexDirection:'column',height:'100%'}}>
                {!activeRun && <div className="small muted" style={{padding:16}}>Select a workflow run to load its persisted execution graph.</div>}
                {activeRun && workflowGraphError && <div className="small" style={{padding:12,color:'var(--danger)',borderBottom:'1px solid var(--line)'}}>Saved graph unavailable for playbook {activeRun.playbookId} v{activeRun.playbookVersion}: {workflowGraphError}</div>}
                {activeRun && !workflowGraphError && !workflowExecGraph.graphLoaded && workflowExecGraph.stepCount===0 && <div className="small muted" style={{padding:16}}>Loading saved Playbook graph / execution records…</div>}
                {activeRun && (workflowExecGraph.graphLoaded || workflowExecGraph.nodes.length>0) && <div style={{flex:1,minHeight: agentExpanded ? 520 : 340}}>
                  <ReactFlow nodes={workflowExecGraph.nodes as any} edges={workflowExecGraph.edges as any} fitView nodesDraggable={false} nodesConnectable={false} elementsSelectable={true} onNodeClick={(_,n)=>setWorkflowDetailStepId(String(n.id||''))} zoomOnDoubleClick={false}>
                    <MiniMap />
                    <Controls />
                    <Background />
                  </ReactFlow>
                </div>}
                {activeRun && workflowExecGraph.unmapped.length > 0 && <details style={{padding:'10px 12px',borderTop:'1px solid var(--line)'}} open><summary className="small muted">Unmapped execution events/steps ({workflowExecGraph.unmapped.length})</summary><div style={{display:'flex',flexDirection:'column',gap:6,marginTop:8}}>{workflowExecGraph.unmapped.map((s:any,i:number)=>{ const id=String(s?.stepId||s?.id||i); return <button key={id+':'+i} className="list-row" style={{textAlign:'left',padding:8,border:'1px solid var(--line)',borderRadius:8,background:workflowDetailStepId===id?'var(--accent-soft)':'transparent'}} onClick={()=>setWorkflowDetailStepId(id)}><div style={{display:'flex',justifyContent:'space-between',gap:8}}><span style={{fontWeight:600,fontSize:12}}>{s?.title||id}</span>{pill(s?.status==='succeeded'?'good':s?.status==='failed'?'bad':(s?.status==='waiting_approval'||s?.status==='blocked')?'warn':'neutral', String(s?.status||'pending'))}</div><div className="small muted">stepId={id} · not matched to saved graph node</div></button>; })}</div></details>}
              </div>
            )}
          </div>
        </div>
        <div style={{border:'1px solid var(--line)',borderRadius:12,padding:12,display:'flex',flexDirection:'column',gap:10,minHeight: agentExpanded ? 280 : 420,maxHeight: agentExpanded ? 420 : undefined,overflow:'auto'}}>
          <div style={{fontWeight:600}}>{execKind==='agent' ? 'Run details' : 'Workflow run details'}</div>
          {execKind==='agent' && !activeAgentRun && <div className="small muted">Select an agent run to inspect cycles, tool inputs/outputs (redacted), approvals, and errors.</div>}
          {execKind==='agent' && activeAgentRun && <>
            <div className="small muted">Status: <b>{activeAgentRun.status}</b> · cycle {activeAgentRun.currentCycle}/{activeAgentRun.maxCycles} · tool calls {activeAgentRun.toolCalls}/{activeAgentRun.maxToolCalls}</div>
            {(activeAgentRun as any).linkedWorkflowRunId && <div className="small muted">Linked workflow run: <button className="link-btn" style={{padding:0}} onClick={()=>{ setExecKind('workflow'); void openWorkflowRunById(String((activeAgentRun as any).linkedWorkflowRunId)); }}>{String((activeAgentRun as any).linkedWorkflowRunId)}</button></div>}
            {activeAgentRun.lastError && <div className="small" style={{color:'var(--danger)'}}>Error: {String(activeAgentRun.lastError)}</div>}
            {activeAgentRun.result && <details open><summary className="small muted">Result</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(activeAgentRun.result,null,2).slice(0,3000)}</pre></details>}
            <div className="label">Cycles / actions</div>
            {agentCycles.length ? agentCycles.map(c => <div key={c.id} style={{padding:'8px 0',borderTop:'1px solid var(--line)'}}>
              <div style={{display:'flex',justifyContent:'space-between',gap:8}}><div><span style={{fontWeight:600}}>Cycle {c.cycleNo}</span> <span className="small muted">({c.selectedTool || 'tool'})</span></div>{pill(c.status==='completed'?'good':c.status==='failed'?'bad':c.status==='waiting_approval'?'warn':'neutral', c.status)}</div>
              {c.error && <div className="small" style={{color:'var(--danger)'}}>{String(c.error).slice(0,500)}</div>}
              {c.toolInput !== undefined && <details><summary className="small muted">Input (redacted)</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(c.toolInput,null,2).slice(0,2000)}</pre></details>}
              {c.observation !== undefined && <details><summary className="small muted">Output (redacted)</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(c.observation,null,2).slice(0,2000)}</pre></details>}
            </div>) : <div className="small muted">No cycles yet.</div>}
            {agentEvents.length > 0 && <details><summary className="small muted">Events ({agentEvents.length})</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap',maxHeight:180,overflow:'auto'}}>{agentEvents.map((e:any)=>`${e.seq} ${e.event}${e.cycleNo?` [cycle ${e.cycleNo}]`:''}${(e.data as any)?.tool?` tool=${(e.data as any).tool}`:''}${(e.data as any)?.actionId?` action=${(e.data as any).actionId}`:''}`).join('\n')}</pre></details>}
          </>}
          {execKind==='workflow' && !activeRun && <div className="small muted">Select a workflow run to inspect persisted status, step states, and linked agent run.</div>}
          {execKind==='workflow' && activeRun && <>
            <div className="small muted">Status: <b>{activeRun.status}</b> · run {activeRun.id.slice(0,20)}</div>
            <div className="small muted">Playbook: {activeRun.playbookId} · v{activeRun.playbookVersion}{(activeRun as any).playbookName ? ` · ${String((activeRun as any).playbookName)}` : ''}</div>
            <div className="small muted">Source: {(activeRun as any).source || activeRun.trigger || 'unknown'} · steps {(((activeRun.stepRuns||activeRun.stepStates)||[]) as any[]).length}</div>
            {(() => { const linked = String((activeRun as any)?.linkedAgentRunId || (activeRun as any)?.input?.parentAgentRunId || (activeRun as any)?.input?.metadata?.parentAgentRunId || ''); return linked ? <div className="small muted">Linked agent run: <button className="link-btn" style={{padding:0}} onClick={()=>{ setExecKind('agent'); void loadAgentRun(linked); }}>{linked}</button></div> : null; })()}
            {activeRun.error && <div className="small" style={{color:'var(--danger)'}}>Error: {String(activeRun.error)}</div>}
            {(() => { const sel = (((activeRun.stepRuns||activeRun.stepStates)||[]) as any[]).find((s:any)=>String(s?.stepId||s?.id||'')===workflowDetailStepId) || null; if (!sel) return <div className="small muted" style={{padding:'8px 0',borderTop:'1px solid var(--line)'}}>Select a node to inspect step details.</div>; const sid = String(sel.stepId||sel.id||''); return <div style={{padding:'8px 0',borderTop:'1px solid var(--line)',display:'flex',flexDirection:'column',gap:6}}>
              <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div style={{fontWeight:700}}>{sel.title||sid}</div>{pill(sel.status==='succeeded'?'good':sel.status==='failed'?'bad':(sel.status==='waiting_approval'||sel.status==='blocked')?'warn':'neutral', String(sel.status||'pending'))}</div>
              <div className="small muted">stepId: {sid} · kind: {String(sel.kind||'step')}{sel.attempt ? ` · attempt ${sel.attempt}` : ''}</div>
              {(sel.startedAt||sel.finishedAt) && <div className="small muted">{sel.startedAt ? `Started: ${new Date(String(sel.startedAt)).toLocaleString()}` : ''}{sel.finishedAt ? ` · Finished: ${new Date(String(sel.finishedAt)).toLocaleString()}` : ''}</div>}
              {sel.actionId && <div className="small muted">Approval action: {String(sel.actionId)}</div>}
              {sel.error && <div className="small" style={{color:'var(--danger)'}}>Error: {String(sel.error)}</div>}
              {sel.input !== undefined && <details><summary className="small muted">Input</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(sel.input,null,2).slice(0,3000)}</pre></details>}
              {sel.output !== undefined && <details open><summary className="small muted">Output / evidence</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(sel.output,null,2).slice(0,3000)}</pre></details>}
              {Array.isArray(sel.evidence) && sel.evidence.length>0 && <details><summary className="small muted">Evidence ({sel.evidence.length})</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap'}}>{JSON.stringify(sel.evidence,null,2).slice(0,3000)}</pre></details>}
            </div>; })()}
            <div className="label">Step states</div>
            {(((activeRun.stepRuns||activeRun.stepStates)||[]) as any[]).length ? (((activeRun.stepRuns||activeRun.stepStates)||[]) as any[]).map((s:any,i:number)=> {
              const sid = String(s.stepId||s.id||i);
              return <button key={sid+':'+i} className="list-row" style={{width:'100%',textAlign:'left',padding:'8px 0',borderTop:'1px solid var(--line)',background:workflowDetailStepId===sid?'var(--accent-soft)':'transparent'}} onClick={()=>setWorkflowDetailStepId(sid)}>
                <div style={{display:'flex',justifyContent:'space-between',gap:8}}><div><span style={{fontWeight:600}}>{s.title||sid}</span> <span className="small muted">({s.kind||'step'})</span></div>{pill(s.status==='succeeded'?'good':s.status==='failed'?'bad':(s.status==='waiting_approval'||s.status==='blocked')?'warn':'neutral', String(s.status||'pending'))}</div>
                {s.error && <div className="small" style={{color:'var(--danger)'}}>{String(s.error).slice(0,300)}</div>}
              </button>;
            }) : <div className="small muted">No step states loaded.</div>}
            {runEvents.length > 0 && <details><summary className="small muted">Workflow events ({runEvents.length})</summary><pre className="small muted" style={{margin:'6px 0 0',whiteSpace:'pre-wrap',maxHeight:180,overflow:'auto'}}>{runEvents.map((e:any)=>`${e.seq||''} ${e.event||e.type||''}${e.stepId?` [${e.stepId}]`:''}`).join('\n')}</pre></details>}
          </>}
        </div>
      </div>
    </Card>}

    {recordPanelOpen && <Card style={{padding:18,display:'flex',flexDirection:'column',gap:12,border:'1px solid #eee9e2',boxShadow:'none'}}>
      <div className="between" style={{gap:12,flexWrap:'wrap'}}>
        <div style={{display:'flex',flexDirection:'column',gap:4}}><div className="row" style={{gap:10,alignItems:'center',flexWrap:'wrap'}}><div style={{fontWeight:700,fontSize:15,color:'var(--text)'}}>Record demo → draft playbook</div><span className="pill amber">Work in progress</span></div><div className="small" style={{color:'var(--muted)'}}>Auto record is off. Manual start/stop/generate controls remain for special cases. Draft only (no auto-publish).</div></div>
        <div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn small ghost icon={RefreshCw} onClick={()=>{ void loadSessions(); void loadRecordings(); }}>Refresh</Btn><Btn small ghost onClick={()=>setRecordPanelOpen(false)}>Close</Btn></div>
      </div>
      <div className="two-col" style={{alignItems:'start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          <label className="label">Session
            <select className="input" value={recSessionId} onChange={e=>setRecSessionId(e.target.value)}>
              <option value="">Select desktop/browser session…</option>
              {sessions.map(s => <option key={s.id} value={s.id}>{s.mode} · {s.title || s.id} · {s.status}</option>)}
            </select>
          </label>
          <Field label="Recording name (optional)" value={recName} onChange={(e:any)=>setRecName(e.target.value)} placeholder="e.g. Login flow demo" />
          <div className="row" style={{gap:8,flexWrap:'wrap'}}>
            {!activeRec ? <Btn primary icon={Circle} disabled={busy || !recSessionId} onClick={()=>void startRecording()}>Start recording</Btn>
              : <Btn icon={Square} disabled={busy} onClick={()=>void stopRecording()}>Stop recording</Btn>}
            <Btn small ghost disabled={busy} onClick={()=>void createSession('desktop')}>New desktop session</Btn>
            <Btn small ghost disabled={busy} onClick={()=>void createSession('browser')}>New browser session</Btn>
            {activeRec && <span className="small muted">Recording: <b>{activeRec.name}</b> ({activeRec.sessionMode}, {activeRec.status})</span>}
          </div>
          {recMsg && <div className="small" style={{padding:10,border:'1px solid var(--line)',borderRadius:10,background:'var(--bg-2)'}}>{recMsg}</div>}
          {!sessions.length && <div className="small muted">No sessions found. Create a desktop/browser session here (or start one from Desktop/Browser screens), then Start recording.</div>}
        </div>
        <div style={{display:'flex',flexDirection:'column',gap:8}}>
          <div className="label">Recordings</div>
          {recordings.length ? recordings.map(r => <div key={r.id} style={{padding:10,border:'1px solid var(--line)',borderRadius:10,display:'flex',flexDirection:'column',gap:6}}>
            <div className="between" style={{gap:8}}><div style={{fontWeight:600,minWidth:0}}>{r.name}</div>{pill(r.status==='draft_generated'?'good':r.status==='recording'?'warn':r.status==='failed'?'bad':'neutral', r.status)}</div>
            <div className="small muted">{r.sessionMode} · evidence {(r.evidence||[]).length} · events {(r.events||[]).length}{r.draftPlaybookId ? ` · draft ${r.draftPlaybookId} v${r.draftVersion || ''}` : ''}</div>
            {r.error && <div className="small" style={{color:'var(--danger)'}}>{r.error}</div>}
                {Array.isArray(r.evidence) && r.evidence.some((e:any)=>e?.type==='kde_workflow' || e?.type==='kde_screenshot' || e?.path || e?.video?.path) && <details open={r.status!=='recording'}><summary className="small muted">Evidence ({(r.evidence||[]).length})</summary><div style={{display:'flex',flexDirection:'column',gap:8,marginTop:6}}>
                  {(r.evidence||[]).filter((e:any)=>e?.type==='kde_workflow' && (e?.video?.path || e?.path)).map((e:any,i:number)=>{ const href = e.video?.path || e.path; return <div key={'v'+i} style={{display:'flex',flexDirection:'column',gap:4}}><a className="small" href={href} target="_blank" rel="noreferrer">Open recording video</a><video src={href} controls style={{width:'100%',maxHeight:260,borderRadius:8,border:'1px solid var(--line)',background:'#000'}} /></div>; })}
                  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{(r.evidence||[]).filter((e:any)=>e?.type==='kde_screenshot' && e?.path).slice(0,12).map((e:any,i:number)=><a key={'s'+i} href={e.path} target="_blank" rel="noreferrer" style={{display:'flex',flexDirection:'column',gap:2,textDecoration:'none'}}><img src={e.path} alt={`Screenshot ${i+1}`} style={{width:160,height:100,objectFit:'cover',borderRadius:8,border:'1px solid var(--line)'}} loading="lazy" /><span className="small muted">Screenshot {i+1}{e.ts?` · ${String(e.ts).slice(11,19)}`:''}</span></a>)}</div>
                </div></details>}
            <div className="row" style={{gap:8,flexWrap:'wrap'}}>
              {r.status === 'recording' && <Btn small icon={Square} disabled={busy} onClick={()=>{ setActiveRec(r); void stopRecording(); }}>Stop</Btn>}
              {r.status !== 'recording' && <Btn small primary icon={Video} disabled={busy} onClick={()=>void generateDraft(r)}>Generate draft</Btn>}
              {r.draftPlaybookId && <Btn small ghost onClick={async()=>{ try { const pb = await api.get<{playbook:PlaybookDto}>(`/v1/playbooks/${r.draftPlaybookId}`); await pick(pb.playbook); } catch(e:any){ setRecMsg(e?.message||'Failed to load draft playbook'); } }}>Open draft</Btn>}
              <Btn small ghost icon={Trash2} disabled={busy} onClick={async()=>{ if(!window.confirm('Delete recording?')) return; setBusy(true); try { await api.delete(`/v1/workflow-recordings/${r.id}`); if(activeRec?.id===r.id) setActiveRec(null); await loadRecordings(); } catch(e:any){ setRecMsg(e?.message||'Delete failed'); } finally { setBusy(false); } }}>Delete</Btn>
            </div>
          </div>) : <Empty icon={Video} title="No recordings yet" detail="Start a recording from a live desktop/browser session." />}
        </div>
      </div>
    </Card>}
  </div>;
}