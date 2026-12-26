import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDate, packFor, PACKS, type Notice } from './rules';
import GlobalDock from './GlobalDock';
import { AuditsPage, ClientsPage, CompliancePage, WorkflowsPage } from './Operations';
import { CaseActivity, CaseWorkflow, CycleTimeline, ReviewBoard } from './CaseFlow';
import { Approval, Assistant, draftReady, Investigation, Legal, Reconciliation, Submission, SUBMITTED, Team, Validation } from './CaseWork';
import { SEED } from './seed';
import { api, ApiClientError } from '../api';
import ChatScreen from '../Chat';
import { useStore } from '../store';
import { Details } from '../Details';
import { ActivityScreen, ComputerScreen, FilesScreen } from '../Screens';
import { AppsScreen, GoalsScreen, MemoryScreen, TasksScreen } from '../AgentScreens';
import PlaybooksScreen from '../PlaybooksScreen';
import './tax-workspace.css';
import AccountData from './AccountData';
import MyFeedback from '../MyFeedback';
import '../real-estate/real-estate-workspace.css'; // scoped under .re21: only the feedback dialog uses it
import { FeedbackDialog } from '../real-estate/Feedback';
import DemoGuide, { demoCase } from './DemoGuide';
import { DEMO_NOTICE } from './demoNotice';
import { JourneyPage, STEPS, WalkBar, type JourneyState } from './Journey';
import { AdvancePage, Brief, ComputationPage, LinkDocs, ReportsPage, VerificationPage } from './Desk';

// Cases are stored by the API (/v1/tax/notices). Older builds kept them in this browser under KEY; they are moved to the account once.
const KEY = 'helm:tax:notices';
const localCases = (): Notice[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || ''); return Array.isArray(v) ? v : []; } catch { return []; } };
const toCreate = (x: Notice) => ({
  ref: x.ref || x.id, client: x.client, dept: x.dept, section: x.section, title: x.title, din: x.din || null, period: x.period, received: x.received,
  deadline: x.deadline, priority: x.priority, status: x.status, assignedCA: x.assignedCA, issues: x.issues, evidence: x.evidence, reconcile: x.reconcile,
  draft: x.draft || null, approval: x.approval || null, timeline: [...x.timeline].slice(0, 200).reverse(),
});

type Page = 'demo' | 'dashboard' | 'overview' | 'case' | 'approvals' | 'clients' | 'compliance' | 'audits' | 'catalog' | 'guide' | 'tax' | 'advance' | 'verification' | 'reports' | AssistPage;
// Shared assistant screens (same as the other domains). The store's section drives them, so their own navigate() calls land here too.
type AssistPage = 'ai' | 'computer' | 'activity' | 'workflows' | 'tasks' | 'library' | 'apps' | 'settings';
const ASSIST: [AssistPage, string, string, string][] = [
  ['ai', '◉', 'Chat', 'chat'], ['activity', '◷', 'Activity', 'activity'], ['workflows', '⌘', 'Workflow', 'workflow'],
  ['computer', '◎', 'Browser & computer', 'computer'], ['tasks', '✓', 'Tasks & goals', 'tasks'], ['library', '▤', 'Documents', 'library'],
  ['apps', '⚯', 'Connectors & apps', 'apps'], ['settings', '⚙', 'Memory & settings', 'memory'],
];
const SECTION_PAGE: Record<string, AssistPage> = { chat: 'ai', computer: 'computer', activity: 'activity', workflow: 'workflows', tasks: 'tasks', goals: 'tasks', ideas: 'tasks', onesphere: 'tasks', library: 'library', files: 'library', apps: 'apps', connections: 'apps', memory: 'settings' };
type Tab = 'overview' | 'issues' | 'evidence' | 'reconcile' | 'legal' | 'draft' | 'approval' | 'submission' | 'workflow' | 'timeline';
const TABS: [Tab, string][] = [['overview', 'Overview'], ['issues', 'Issues & questions'], ['evidence', 'Documents & evidence'], ['reconcile', 'Reconciliation'], ['legal', 'Legal rules'], ['draft', 'Response draft'], ['approval', 'Review & approval'], ['submission', 'Submission & follow-up'], ['workflow', 'Workflow'], ['timeline', 'Activity']];
const DONE = ['Approved', ...SUBMITTED.filter((x) => !['Further information requested', 'Hearing scheduled', 'Demand raised', 'Appeal required'].includes(x))];
const MARKS = [['#edf3ee', '#416d5b'], ['#f2eee7', '#947348'], ['#eeeefa', '#68669b'], ['#f8eeee', '#a15d5b'], ['#eaf0f6', '#53728d']];

const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const daysLeft = (iso: string) => Math.round((new Date(`${iso}T00:00:00`).getTime() - today().getTime()) / 86400000);
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const initials = (s: string) => s.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export default function TaxWorkspace(props: { userName: string; onSignOut: () => void }) {
  const [notices, setNotices] = useState([] as Notice[]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState("dashboard" as Page);
  const [caseId, setCaseId] = useState('');
  const [tab, setTab] = useState("overview" as Tab);
  const [dept, setDept] = useState(''); const [prio, setPrio] = useState(''); const [stat, setStat] = useState(''); const [q, setQ] = useState('');
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const timer = useRef(0);
  // TN-1 intake: notice read by the server (WU-01..03); the CA confirms before it is saved.
  const formRef = useRef(null as HTMLFormElement | null);
  const [reading, setReading] = useState('');
  const [upload, setUpload] = useState(null as null | { fileId: string; fileName: string });
  const [intake, setIntake] = useState(null as any);
  const [confirm, setConfirm] = useState({ identity: false, authenticity: false, dates: false });
  const saveTimer = useRef(0);
  const typed = useRef('');
  const [role, setRole] = useState('owner');
  const [team, setTeam] = useState(false);
  const [linkTo, setLinkTo] = useState(null as null | Notice);

  const reload = async (): Promise<Notice[]> => { const r = (await api.get('/v1/tax/notices')) as { notices: Notice[]; role: string }; setNotices(r.notices); setRole(r.role); return r.notices; };
  const importCases = async (list: Notice[]) => { for (const x of list) await api.post('/v1/tax/notices', toCreate(x)); return reload(); };
  useEffect(() => {
    (async () => {
      try {
        const list = await reload();
        const local = localCases();
        if (!list.length && local.length) {
          await importCases(local);
          localStorage.removeItem(KEY); // only after every case reached the server
          toast(`Moved ${local.length} case(s) from this browser to your account`);
        }
      } catch (e: any) { setLoadError(e?.message || 'Could not load notices'); }
      finally { setLoading(false); }
    })();
  }, []);
  useEffect(() => { document.title = 'Helm — Notice & Response'; }, []);
  // AI drafts run in the background on the server; refresh until Helm finishes.
  const working = notices.some((x) => x.working);
  useEffect(() => { if (!working) return; const t = window.setInterval(() => { reload().catch(() => {}); }, 5000); return () => window.clearInterval(t); }, [working]);

  const toast = (m: string) => { setToastMsg(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToastMsg(''), 2600); };
  const n = notices.find((x) => x.id === caseId) || notices[0];
  // TN-2: evidence match report + client upload links for the open case.
  const [evReport, setEvReport] = useState(null as any);
  const [links, setLinks] = useState([] as any[]);
  const [newLink, setNewLink] = useState(null as null | { url: string; message: string });
  const loadLinks = (id: string) => api.get(`/v1/tax/notices/${id}/requests`).then((r) => setLinks((r as { requests: any[] }).requests)).catch(() => setLinks([]));
  useEffect(() => { setEvReport(null); setNewLink(null); setLinks([]); }, [n?.id]);
  useEffect(() => { if (n && tab === 'evidence') loadLinks(n.id); }, [n?.id, tab]);
  const putNotice = (x: Notice) => setNotices((all) => all.map((y) => (y.id === x.id ? x : y)));
  const reloadCase = async (id: string) => { try { putNotice((await api.get<{ notice: Notice }>(`/v1/tax/notices/${id}`)).notice); } catch {} };
  async function findEvidence(x: Notice) {
    setBusy('ev');
    try {
      const r = (await api.post(`/v1/tax/notices/${x.id}/evidence/match`, {})) as { notice: Notice; report: any };
      putNotice(r.notice); setEvReport(r.report); toast(r.notice.timeline[0]?.text || 'Evidence matched');
    } catch (e: any) { toast(`Not matched: ${e?.message || e}`); } finally { setBusy(''); }
  }
  async function markNA(x: Notice, k: number, on: boolean) {
    const ev = x.evidence.map((e, i) => (i !== k ? e : on ? { ...e, availability: 'Available' as const, verification: 'Not applicable', reason: `Not applicable — ${props.userName}` } : { ...e, availability: 'Missing' as const, verification: 'Missing', reason: 'reset by the CA — run Find & verify' }));
    await save(x.id, { evidence: ev }, `${x.evidence[k].doc} (${x.evidence[k].issue}) ${on ? 'marked not applicable' : 'needed again'} by ${props.userName}`).catch(() => {});
  }
  async function markIssueNA(x: Notice, k: number, on: boolean) {
    const tag = `Issue ${String(k + 1).padStart(2, '0')}`; // same label the API gives evidence rows
    const issues = x.issues.map((i, j) => (j !== k ? i : { ...i, status: on ? 'Not applicable' : 'Evidence gap' }));
    const evidence = x.evidence.map((e) => (e.issue !== tag || !e.auto ? e : on ? { ...e, availability: 'Available' as const, verification: 'Not applicable', reason: `Question not applicable — ${props.userName}` } : e.verification === 'Not applicable' ? { ...e, availability: 'Missing' as const, verification: 'Missing', reason: 'question needed again — run Find & verify' } : e));
    await save(x.id, { issues, evidence }, `Question ${k + 1} ${on ? 'marked not applicable' : 'needed again'} by ${props.userName}`).catch(() => {});
  }
  async function requestDocs(x: Notice) {
    try {
      const r = (await api.post(`/v1/tax/notices/${x.id}/requests`, {})) as { request: { path: string; message: string } };
      setNewLink({ url: `${location.origin}${r.request.path}`, message: r.request.message }); loadLinks(x.id); reload();
    } catch (e: any) { toast(e?.message || String(e)); }
  }
  // Every change goes to the API; the server's copy replaces ours, so the screen never shows unsaved state as saved.
  async function save(id: string, patch: Record<string, unknown>, event?: string, apply = true) {
    try {
      const r = (await api.patch(`/v1/tax/notices/${id}`, event ? { ...patch, event } : patch)) as { notice: Notice };
      if (apply) setNotices((all) => all.map((x) => (x.id === id ? r.notice : x)));
      return r.notice as Notice;
    } catch (e: any) {
      toast(`Not saved: ${e?.message || 'server unavailable'} — reloading`);
      reload().catch(() => {});
      throw e;
    }
  }
  const store = useStore() as any;
  const [research, setResearch] = useState('');
  const pending = (store.workspace?.actions ?? []).filter((a: any) => a.status === 'awaiting_review').length;
  useEffect(() => { const p = SECTION_PAGE[store.section]; if (p) setPage(p); }, [store.section]);
  const [journey, setJourney] = useState(null as JourneyState | null); const [walk, setWalk] = useState(null as number | null); const [guideMode, setGuideMode] = useState('see' as 'see' | 'do'); const [feedback, setFeedback] = useState(false);
  const go = (p: Page, id?: string, t: Tab = 'overview') => { setWalk(null); if (id) setCaseId(id); setPage(p); setTab(t); setNote(''); store.navigate(ASSIST.find((a) => a[0] === p)?.[3] || 'tax'); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const walkTo = (i: number) => { if (!journey?.finished) return; go('case', journey.finished, STEPS[i].tab as Tab); setWalk(i); };
  // First visit opens the guide. Guests (judges, free sign-in) get the example data at once; a real account adds it with one button.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    (async () => {
      const get = () => api.get<JourneyState>('/v1/tax/journey');
      try {
        const email = (await api.get<{ user: { email: string } }>('/v1/auth/me')).user.email; // the store shows a placeholder until it has loaded
        const seen = `helm:guide:${email}`; if (!localStorage.getItem(seen)) { localStorage.setItem(seen, '1'); go('guide'); }
        let st = await get(); setJourney(st);
        if (!st.finished && email.endsWith('@helm.demo') && !localStorage.getItem(seen + ':data')) {
          setJourney({ ...st, preparing: true });
          st = await api.post<JourneyState>('/v1/tax/journey/start', {}); localStorage.setItem(seen + ':data', '1'); await reload(); setJourney(st); // once: a guest who removes the example does not get it back
        }
      } catch (e: any) { toast(e?.message || String(e)); get().then(setJourney, () => {}); }
    })();
  }, []);
  useEffect(() => { if (page === 'guide' && journey) api.get<JourneyState>('/v1/tax/journey').then((x) => { if (!x.preparing) setJourney(x); }, () => {}); }, [page]); // steps done by hand on the case count

  const open = notices.filter((x) => !DONE.includes(x.status));
  const stats = [
    ['Total notices', '▣', notices.length, 'Across all active clients'],
    ['Action required', '↗', open.length, 'Not yet approved'],
    ['Urgent', '!', open.filter((x) => daysLeft(x.deadline) <= 3).length, 'Deadline within 3 days'],
    ['Drafting', '✎', open.filter((x) => !['Pending approval'].includes(x.status)).length, 'Investigation or rebuild in progress'],
    ['Pending approval', '◉', notices.filter((x) => x.status === 'Pending approval').length, 'Draft matches every rule'],
    ['Approved', '✓', notices.filter((x) => DONE.includes(x.status)).length, 'Approved or submitted'],
  ] as const;
  const rows = notices.filter((x) => (!dept || x.dept === dept) && (!prio || x.priority === prio) && (!stat || x.status === stat) && (!q || `${x.client} ${x.ref || x.id} ${x.section} ${x.dept} ${x.status}`.toLowerCase().includes(q.toLowerCase())));
  const statuses = useMemo(() => [...new Set(notices.map((x) => x.status))], [notices]);
  const deadlines = [...open].sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 3);
  const activity = notices.flatMap((x) => x.timeline.map((t) => ({ ...t, client: x.client }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
  const review = notices.filter((x) => x.status === 'Pending approval' || x.status === 'Needs consultant input');

  // TN-3..6: one call per step; the server checks, records and answers with the case.
  async function act(x: Notice, path: string, body: any = {}) {
    setBusy(path.split('/')[0]);
    try {
      const r = (await api.post(`/v1/tax/notices/${x.id}/${path}`, body)) as { notice: Notice };
      putNotice(r.notice); toast(r.notice.working ? `${r.notice.working} — Helm will update this case when it is done` : r.notice.timeline[0]?.text || 'Done'); return r.notice;
    } catch (e: any) {
      toast(e?.message || String(e));
      if (e?.code === 'strategy_not_validated') setTab('issues');
      return null;
    } finally { setBusy(''); }
  }
  const generate = (x: Notice) => act(x, 'draft').then((r) => r && setTab('draft'));

  function editDraft(x: Notice, text: string) {
    typed.current = text;
    setNotices((all) => all.map((c) => (c.id === x.id ? { ...c, draft: { ...c.draft!, text } } : c)));
    // Saved after a short pause; the server re-checks it (and withdraws an approval). Its answer is shown only if no newer typing happened.
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      api.patch(`/v1/tax/notices/${x.id}`, { draft: { text } }).then((r: any) => { if (typed.current === text) putNotice(r.notice); },
        (e: any) => { toast(`Not saved: ${e?.message || 'server unavailable'} — reloading`); reload().catch(() => {}); });
    }, 700);
  }

  function resetIntake() { setUpload(null); setIntake(null); setReading(''); setConfirm({ identity: false, authenticity: false, dates: false }); }
  async function readNotice(src: { file?: File; text?: string }) {
    setIntake(null); setConfirm({ identity: false, authenticity: false, dates: false });
    let body: { fileId?: string; text?: string } = { text: src.text }; let up = upload;
    try {
      if (src.file) {
        setReading('Uploading notice…');
        const contentBase64 = await new Promise((ok: (v: string) => void, bad) => { const r = new FileReader(); r.onerror = () => bad(new Error('Could not read the file')); r.onload = () => ok(String(r.result).split(',').pop() || ''); r.readAsDataURL(src.file!); });
        const r = (await api.post('/v1/files/upload', { name: src.file.name, mimeType: src.file.type || 'application/octet-stream', size: src.file.size, contentBase64, source: 'tax_notice', folder: 'Tax notices' })) as { file: { id: string; name: string } };
        up = { fileId: r.file.id, fileName: r.file.name }; setUpload(up); body = { fileId: up.fileId };
      }
      setReading('Reading the notice…');
      let x: any;
      for (let i = 0; ; i++) {
        try { x = ((await api.post('/v1/tax/notices/extract', body)) as { extraction: any }).extraction; break; }
        catch (e) { if (!(e instanceof ApiClientError && e.code === 'processing') || i >= 40) throw e; await new Promise((r) => setTimeout(r, 1000)); }
      }
      const el = formRef.current!.elements as any, fv = x.fields, set = (k: string, v?: string) => { if (v && el[k]) el[k].value = v; };
      set('client', fv.taxpayer?.value); set('din', fv.din?.value); set('period', fv.period?.value); set('title', x.classification.category);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fv.deadline?.value || '')) set('deadline', fv.deadline.value);
      set('priority', x.classification.urgency); set('issues', x.issues.map((i: any) => i.ask).join('\n'));
      setIntake({ ...x, packValue: x.dept && fv.section ? `${x.dept}|${fv.section.value}` : '' });
      setReading('');
    } catch (e: any) { setReading(''); toast(e?.code === 'unreadable' ? `${e.message}. You can still fill the form by hand.` : `Could not read the notice: ${e?.message || e}`); }
  }

  async function register(form: HTMLFormElement) {
    const f = new FormData(form);
    const [d, section] = String(f.get('pack')).split('|');
    const file = upload?.fileName || (intake ? 'pasted text' : '');
    const asks = String(f.get('issues') || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (!file) { toast('Upload the notice or paste its text first'); return; }
    if (intake && !(confirm.identity && confirm.authenticity && confirm.dates)) { toast('Confirm taxpayer identity, notice authenticity and dates first'); return; }
    if (!asks.length) { toast('Add at least one point the notice raises'); return; }
    const ref = `NTC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const x: Notice = {
      id: ref, ref, client: String(f.get('client')).trim(), dept: d as Notice['dept'], section, title: String(f.get('title')).trim() || `Notice under Section ${section}`,
      received: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), deadline: String(f.get('deadline')), priority: f.get('priority') as Notice['priority'],
      status: 'Investigation', din: String(f.get('din')).trim() || undefined, period: String(f.get('period')).trim(), assignedCA: props.userName,
      issues: asks.map((ask) => {
        const r = intake?.issues.find((i: any) => i.ask === ask); // WU-03 details survive when the CA kept the line as read
        return { ask, action: 'Explanation to be confirmed from client records', status: 'Not started', ...(r ? { ref: upload ? `Notice p.${r.page} line ${r.line}` : `Pasted text line ${r.line}`, amount: r.amount, period: r.period, expectedEvidence: r.expectedEvidence } : {}) };
      }),
      evidence: [{ doc: `Original notice (${file})`, issue: 'All', availability: 'Available', verification: 'Uploaded' }], reconcile: [],
      timeline: [{ at: new Date().toISOString(), text: 'Notice registered' }],
    };
    try {
      const checkpoint = { identity: true, authenticity: true, dates: true, by: props.userName, at: new Date().toISOString() };
      const link = linkTo ? { linkedTo: linkTo.id } : {};
      const withIntake = intake ? { timeline: undefined, intake: { fileId: upload?.fileId ?? null, fileName: upload?.fileName ?? null, extractedAt: intake.extractedAt, summary: intake.summary, flags: intake.flags, fields: intake.fields, category: intake.classification.category, template: intake.classification.template, checkpoint } } : {};
      const r = (await api.post('/v1/tax/notices', { ...toCreate(x), ...withIntake, ...link })) as { notice: Notice };
      setNotices((all) => [r.notice, ...all]); if (linkTo) { setLinkTo(null); reload().catch(() => {}); } setModal(false); resetIntake(); form.reset(); go('case', r.notice.id); toast('Notice registered — generate the AI draft when ready');
    } catch (e: any) { toast(`Not registered: ${e?.message || 'server unavailable'}`); }
  }

  const pill = (p: string) => <span className={`tx-pill tx-${p.toLowerCase()}`}>{p}</span>;
  const crumb = page === 'demo' ? 'Demo guide' : page === 'case' ? 'Notice Investigation' : page === 'approvals' ? 'Review & Approval' : page === 'clients' ? 'Clients' : page === 'compliance' ? 'Compliance calendar' : page === 'audits' ? 'Tax audits' : page === 'catalog' ? 'Workflows' : page === 'guide' ? 'Start here' : page === 'overview' ? 'Overview' : page === 'tax' ? 'Tax Computation' : page === 'advance' ? 'Advance Tax' : page === 'verification' ? 'Tax Verification' : page === 'reports' ? 'Reports & Export' : ASSIST.find((a) => a[0] === page)?.[2] || 'Notice & Response';
  const userInitials = initials(props.userName) || 'ME';
  const allOk = !!n && draftReady(n);
  const pack = n && packFor(n);

  const caseTab = !n ? null : {
    overview: <div className="tx-issue-grid">
      <Brief n={n} role={role} act={(p, body) => act(n, p, body)} busy={busy} />
      <div className="tx-panel tx-issue" data-tour="notice"><div className="tx-eyebrow">Notice understanding</div><h4>What the department is asking</h4><p>{n.title}. The notice raises {n.issues.length} point(s): {n.issues.map((i) => i.ask).join('; ')}.</p><div className="tx-evidence">Source: {n.intake ? `${n.intake.fileName || 'pasted notice text'} · confirmed by ${n.intake.checkpoint.by}` : 'original notice'} · {n.din ? `DIN ${n.din}` : 'DIN not captured yet'}{n.intake?.flags.length ? ` · ${n.intake.flags.length} intake warning(s): ${n.intake.flags.join('; ')}` : ''}</div></div>
      <div className="tx-panel tx-issue"><div className="tx-eyebrow">Next best action</div><h4>{n.approval ? 'Nothing to do here: the reply is approved' : n.draft ? (allOk ? 'Review and approve the draft' : 'Resolve failing rules') : 'Generate the AI draft'}</h4><p>{n.draft ? `Draft attempt ${n.draft.attempts.length} — ${n.draft.checks.filter((c) => c.ok).length}/${n.draft.checks.length} rules matched.` : 'Helm drafts a point-wise reply from the case facts and checks it against the rules for this section.'}</p><div className="tx-evidence">{n.evidence.filter((e) => e.availability !== 'Available').length} evidence gap(s) flagged</div></div>
      <div className="tx-panel tx-issue"><div className="tx-eyebrow">Rule pack</div><h4>{pack ? `${n.dept} · Section ${n.section}` : 'No rule pack'}</h4><p>{pack ? `${pack.rules.length} rules from the ${pack.act} must hold before the reply can be approved.` : 'This section has no rule pack yet; the consultant reviews the draft manually.'}</p><div className="tx-evidence">Rules are checked on every draft and every edit</div></div>
      <div className="tx-panel tx-issue"><div className="tx-eyebrow">Professional control</div><h4>Approval remains with the CA</h4><p>Helm prepares and rebuilds the draft. A draft that fails a rule cannot be approved unless an authorised reviewer records an exception.</p><div className="tx-evidence">No automatic submission</div></div>
    </div>,
    issues: <div className="tx-panel" style={{ padding: 18 }}><h3 className="tx-h">Issue register</h3><div className="tx-table-wrap"><table><thead><tr><th>#</th><th>Department request</th><th>Amount · period</th><th>Expected evidence</th><th>Proposed explanation</th><th>Status</th></tr></thead><tbody>{n.issues.map((i, k) => <tr key={k}><td>{String(k + 1).padStart(2, '0')}</td><td style={{ whiteSpace: 'normal', width: '38%' }}>{i.ask}{i.ref && <div className="tx-sub" style={{ fontSize: 10 }}>{i.ref}</div>}</td><td>{[i.amount && `₹ ${i.amount}`, i.period].filter(Boolean).join(' · ') || '—'}</td><td style={{ whiteSpace: 'normal', minWidth: 140 }}>{i.expectedEvidence?.join(', ') || '—'}</td><td style={{ whiteSpace: 'normal', minWidth: 180 }}>{i.action}</td><td>{i.status}<label style={{ display: 'block', fontSize: 10, whiteSpace: 'nowrap', marginTop: 4 }}><input type="checkbox" checked={i.status === 'Not applicable'} disabled={!!n.approval} onChange={(ev) => void markIssueNA(n, k, ev.currentTarget.checked)} /> Not applicable</label></td></tr>)}</tbody></table></div><Investigation n={n} role={role} act={(p) => act(n, p)} save={save} busy={busy} /></div>,
    evidence: <div className="tx-panel" style={{ padding: 18 }}>
      <div className="tx-panel-head" style={{ padding: 0 }}><div><h3 className="tx-h">Evidence register</h3><p className="tx-sub">Documents each issue needs, matched to the client's files and verified. Partial or missing documents go into the reply as "to be furnished" — never asserted.</p></div>
        <div className="tx-actions"><button className="tx-btn" disabled={busy === 'ev'} onClick={() => findEvidence(n)}>{busy === 'ev' ? 'Matching…' : '⌕ Find & verify evidence'}</button><button className="tx-btn tx-primary" onClick={() => requestDocs(n)}>✉ Request missing documents</button></div></div>
      <div className="tx-table-wrap"><table><thead><tr><th>Document</th><th>Related issue</th><th>Availability</th><th>Verification</th><th>Why / file</th><th></th></tr></thead><tbody>{n.evidence.map((e, k) => <tr key={k}><td>{e.doc}</td><td>{e.issue}</td><td>{e.availability}</td><td>{e.verification}</td><td style={{ whiteSpace: 'normal', minWidth: 200 }}>{e.reason}{e.fileName && <div className="tx-sub" style={{ fontSize: 10 }}>{e.fileName}</div>}</td>
        <td>{e.auto && e.verification !== 'Verified' && <label style={{ fontSize: 10, whiteSpace: 'nowrap' }}><input type="checkbox" checked={e.verification === 'Not applicable'} onChange={(ev) => markNA(n, k, ev.currentTarget.checked)} /> N/A</label>}</td></tr>)}</tbody></table></div>
      {evReport && <div className="tx-panel" style={{ padding: 12, marginTop: 12 }} data-testid="ev-report"><b style={{ fontSize: 12 }}>Missing-document report</b> <span className="tx-sub">({evReport.searched} file(s) searched)</span>
        <ul style={{ fontSize: 11, margin: '6px 0', paddingLeft: 18 }}>
          {evReport.missing.filter((m: any) => n.evidence.some((e) => e.doc === m.doc && e.issue === m.issue && ['Missing', 'Incomplete', 'Conflicting'].includes(e.verification))).map((m: any, i: number) => <li key={'m' + i}>{m.doc} ({m.issue}) — {m.state}: {m.reason}</li>)}
          {evReport.duplicates.map((d: any, i: number) => <li key={'d' + i}>Duplicate: {d.fileName} is the same file as {d.sameAs} (ignored)</li>)}
          {evReport.irrelevant.map((d: any, i: number) => <li key={'i' + i}>Not used: {d.fileName} — {d.reason}</li>)}
          {evReport.priorNotices.map((p: any, i: number) => <li key={'p' + i}>Earlier notice for this client: {p.ref} (section {p.section}, {p.period})</li>)}
          {!evReport.missing.length && !evReport.duplicates.length && !evReport.irrelevant.length && <li>Every required document is matched.</li>}
        </ul></div>}
      {newLink && <div className="tx-panel" style={{ padding: 12, marginTop: 12 }} data-testid="new-link"><b style={{ fontSize: 12 }}>Upload link for the client</b> <span className="tx-sub">— shown once; Helm has not sent it. Share it with the client yourself.</span>
        <input readOnly value={newLink.url} aria-label="Client upload link" style={{ width: '100%', margin: '6px 0' }} onFocus={(e) => e.currentTarget.select()} />
        <textarea readOnly rows={6} value={`${newLink.message}\n\n${newLink.url}`} aria-label="Message for the client" style={{ width: '100%' }} />
        <button className="tx-btn" onClick={() => navigator.clipboard?.writeText(`${newLink.message}\n\n${newLink.url}`).then(() => toast('Message and link copied'), () => toast('Copy failed — select the text instead'))}>Copy message + link</button></div>}
      {links.length > 0 && <div style={{ marginTop: 12 }}><b style={{ fontSize: 12 }}>Upload links</b><ul style={{ fontSize: 11, paddingLeft: 18 }}>{links.map((l) => <li key={l.id}>{l.docs.length} document(s), {l.docs.reduce((a: number, d: any) => a + d.received, 0)} file(s) received · {l.revoked ? 'revoked' : new Date(l.expiresAt) < new Date() ? 'expired' : `valid until ${l.expiresAt.slice(0, 10)}`} {!l.revoked && <button className="tx-textlink" onClick={() => api.post(`/v1/tax/notices/${n.id}/requests/${l.id}/revoke`, {}).then(() => { loadLinks(n.id); reload(); toast('Link revoked'); }, (e: any) => toast(e?.message || String(e)))}>Revoke</button>}<LinkDocs noticeId={n.id} link={l} toast={toast} onChange={() => { loadLinks(n.id); void reloadCase(n.id); }} /></li>)}</ul></div>}
    </div>,
    reconcile: <Reconciliation n={n} save={save} />,
    legal: <Legal n={n} role={role} act={(p, body) => act(n, p, body)} save={save} pack={pack} />,
    draft: <div className="tx-draft">
      <div className="tx-panel tx-issue">
        <div className="tx-panel-row"><h4>Response draft{n.draft?.version ? ` v${n.draft.version}` : ''} · {n.approval ? 'Approved' : 'Not final'}</h4>{!n.approval && !SUBMITTED.includes(n.status) && <button className="tx-btn tx-primary" disabled={!!busy} onClick={() => generate(n)}>{busy === 'draft' ? 'Drafting…' : n.draft ? '↻ Rebuild draft' : '✦ Generate AI draft'}</button>}</div>
        {n.draft ? <textarea className="tx-editor" value={n.draft.text} readOnly={SUBMITTED.includes(n.status) || !!n.working} onChange={(e) => editDraft(n, e.target.value)} aria-label="Response draft" spellCheck /> : <p>No draft yet. Helm will draft a reply from the issues, evidence and the {pack ? `Section ${n.section}` : 'notice'} rules, check it, and rebuild it until every rule is met. Run the investigation and validate the strategy first.</p>}
      </div>
      <div className="tx-panel tx-issue">
        <h4>Rule check {n.draft && `· ${n.draft.checks.filter((c) => c.ok).length}/${n.draft.checks.length}`}</h4>
        {n.draft ? <ul className="tx-rules">{n.draft.checks.map((c) => <li key={c.id} className={c.ok ? 'tx-ok' : 'tx-bad'}><span>{c.ok ? '✓' : '✕'}</span><div><b>{c.label}</b>{!c.ok && <small>{c.fix}</small>}</div></li>)}</ul> : <p>Rules are checked as soon as a draft exists.</p>}
        {n.draft && <><h4 style={{ marginTop: 14 }}>Draft attempts</h4><ul className="tx-rules">{n.draft.attempts.slice(-6).map((a) => <li key={a.n} className={a.failed.length ? 'tx-bad' : 'tx-ok'}><span>{a.n}</span><div><b>{a.source}</b><small>{a.failed.length ? `Failed: ${a.failed.join('; ')}` : 'All rules matched'} · {ago(a.at)}</small></div></li>)}</ul></>}
        <Validation n={n} />
      </div>
    </div>,
    approval: <><ReviewBoard n={n} /><div style={{ height: 14 }} /><Approval n={n} role={role} act={(p, body) => act(n, p, body)} busy={busy} /></>,
    submission: <Submission n={n} role={role} act={(p, body) => act(n, p, body)} toast={toast} onFollowUpNotice={() => { setLinkTo(n); setModal(true); }} />,
    workflow: <CaseWorkflow n={n} reload={() => void reloadCase(n.id)} toast={toast} />,
    timeline: <CaseActivity n={n} onNotice={putNotice} toast={toast} />,
  }[tab];

  return (
    <div className="txw">
      <div className="tx-app">
        <aside className="tx-sidebar">
          <div className="tx-brand"><div className="tx-brandmark">H</div><div className="tx-brandname">HelmUI.<small>LEGAL / TAX INTELLIGENCE</small></div></div>
          <nav className="tx-nav">
            <div className="tx-nav-label">Workspace</div>
            <button className={page === 'demo' ? 'tx-active' : ''} onClick={() => go('demo')}><span className="tx-ico">★</span>Demo guide (judges)</button>
            <button className={page === 'dashboard' || page === 'case' ? 'tx-active' : ''} onClick={() => go('dashboard')}><span className="tx-ico">▣</span>Notice &amp; Response <span className="tx-count">{open.length}</span></button>
            <button className={page === 'catalog' ? 'tx-active' : ''} onClick={() => go('catalog')}><span className="tx-ico">⌘</span>Notice workflows (NR / TC)</button>
            <button className={page === 'guide' ? 'tx-active' : ''} onClick={() => go('guide')}><span className="tx-ico">★</span>Start here: 12-step guide</button>
            <button className={page === 'overview' ? 'tx-active' : ''} onClick={() => go('overview' as Page)}><span className="tx-ico">⌂</span>Overview</button>
          </nav>
          <div className="tx-workspace-label">Intelligence</div>
          <nav className="tx-nav">
            {([['ai', '✦', 'Chat – AI Assistant'], ['activity', '◷', 'Activity & History'], ['workflows', '⌘', 'Workflows']] as [Page, string, string][]).map(([id, i, l]) => <button key={id} className={page === id ? 'tx-active' : ''} onClick={() => go(id)}><span className="tx-ico">{i}</span>{l}{id === 'activity' && pending > 0 && <span className="tx-count">{pending}</span>}</button>)}
          </nav>
          <div className="tx-workspace-label">Practice</div>
          <nav className="tx-nav">
            {([['clients', '♙', 'Clients'], ['library', '▤', 'Documents'], ['tax', '▦', 'Tax Computation'], ['advance', '◷', 'Advance Tax'], ['verification', '✓', 'Tax Verification'], ['compliance', '◷', 'Compliance calendar'], ['audits', '✓', 'Tax audits'], ['approvals', '◉', 'Review & Approval'], ['reports', '▥', 'Reports & Export']] as [Page, string, string][]).map(([id, i, l]) => <button key={id} className={page === id ? 'tx-active' : ''} onClick={() => go(id)}><span className="tx-ico">{i}</span>{l}</button>)}
            <button onClick={() => setTeam(true)}><span className="tx-ico">♙</span>Team &amp; roles</button>
          </nav>
          <div className="tx-workspace-label">Assistant tools</div>
          <nav className="tx-nav">
            {ASSIST.filter(([id]) => !['ai', 'activity', 'workflows', 'library', 'tasks'].includes(id)).map(([id, i, l]) => <button key={id} className={page === id ? 'tx-active' : ''} onClick={() => go(id)}><span className="tx-ico">{i}</span>{l}</button>)}
          </nav>
          <div className="tx-side-bottom"><div className="tx-help-card"><b>Professional control.</b><p>AI-assisted research. Evidence-first drafting. Final approval by you.</p><button onClick={() => go('activity')}>View audit history ↗</button></div>
            <div className="tx-profile"><div className="tx-avatar">{userInitials}</div><div><b>{props.userName}</b><small>Tax Consultant</small></div><button style={{ marginLeft: 'auto', border: 0, background: 'none', color: '#5f6861', fontSize: 11 }} onClick={props.onSignOut} title="Sign out">Sign out</button></div></div>
        </aside>
        <main>
          <header className="tx-topbar"><div className="tx-crumb">HelmUI / Workspace <span style={{ padding: '0 8px', color: '#5f6861' }}>/</span> <strong>{crumb}</strong></div><div className="tx-top-actions"><input className="tx-search" placeholder="⌕  Search notices, clients..." value={q} onChange={(e) => { setQ(e.target.value); if (page !== 'dashboard') go('dashboard'); }} aria-label="Search notices" /><Bell open={(id) => go('case', id)} /><button className="tx-iconbtn" onClick={() => go('approvals')} aria-label="Review queue">♧{review.length > 0 && <i className="tx-dot"></i>}</button><button className="tx-iconbtn" onClick={props.onSignOut} aria-label="Sign out" title="Sign out">⎋</button><div className="tx-avatar" style={{ width: 32, height: 32, fontSize: 11 }}>{userInitials}</div></div></header>
          <div className="tx-content">
            {page === 'demo' && <DemoGuide n={demoCase(notices)} onLoadNotice={() => { setModal(true); void readNotice({ text: DEMO_NOTICE }); }} openCase={(t) => go('case', demoCase(notices)?.id, t as Tab)} reload={reload} toast={toast} />}
            {page === 'guide' && <JourneyPage st={journey} setSt={setJourney} reload={reload} notices={notices} walk={walkTo} openCase={(id, t) => go('case', id, t as Tab)} onFeedback={() => setFeedback(true)} toast={toast} role={role} start={guideMode} />}
            {page === 'case' && walk !== null && <WalkBar step={walk} go={walkTo} stop={(end) => { setGuideMode(end ? 'do' : 'see'); go('guide'); }} />}
            {page === 'overview' && <section className="tx-page tx-active">
              <div className="tx-pagehead"><div><div className="tx-eyebrow">Practice at a glance</div><h1>Overview.</h1><p>Open notices, deadlines and what is waiting for you.</p></div></div>
              <div className="tx-stats">{stats.map(([l, i, v, s]) => <div className="tx-stat" key={l}><div className="tx-stat-top">{l} <span className="tx-stat-icon">{i}</span></div><strong>{String(v).padStart(2, '0')}</strong><small>{s}</small></div>)}</div>
              <div className="tx-panel" style={{ padding: 20, marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}><button className="tx-btn tx-primary" onClick={() => go('dashboard')}>Open notice register</button><button className="tx-btn" onClick={() => go('approvals')}>Review queue ({review.length})</button><button className="tx-btn" onClick={() => go('compliance')}>Compliance calendar</button><button className="tx-btn" onClick={() => go('ai')}>✦ Ask the AI assistant</button></div>
            </section>}
            {page === 'dashboard' && <section className="tx-page tx-active">
              <div className="tx-pagehead"><div><div className="tx-eyebrow">Your case command centre</div><h1>Notice &amp; Response</h1><p>Every notice gets an AI-drafted reply, checked rule by rule against its section and rebuilt until it holds. You approve.</p></div><div className="tx-actions"><button className="tx-btn" onClick={() => go('approvals')}>◉ &nbsp;Review queue ({review.length})</button><button className="tx-btn tx-primary" data-tour="new" onClick={() => setModal(true)}>＋ &nbsp;New notice</button></div></div>
              <div className="tx-hero"><div className="tx-hero-copy"><div className="tx-hero-tag">Clarity at every stage</div><h2>Every notice deserves a well-founded response.</h2><p>Bring client records, financial evidence and the section's rules together in one controlled workspace.</p><button className="tx-hero-btn" onClick={() => go('case', deadlines[0]?.id || n?.id)}>Open the most urgent case &nbsp;→</button></div><div className="tx-hero-art"><img src="/tax/desk.svg" alt="" /><img src="/tax/books.svg" alt="" /></div></div>
              <div className="tx-stats">{stats.map(([l, i, v, s]) => <div className="tx-stat" key={l}><div className="tx-stat-top">{l} <span className="tx-stat-icon" style={i === '!' ? { background: '#fff0ed', color: '#b84c47' } : undefined}>{i}</span></div><strong>{String(v).padStart(2, '0')}</strong><small>{s}</small></div>)}</div>
              <div className="tx-grid-main">
                <section className="tx-panel"><div className="tx-panel-head"><div><h3>Notice register</h3><p>Track every case from receipt to approval</p></div><button className="tx-textlink" onClick={() => setModal(true)}>Register notice →</button></div>
                  <div className="tx-table-tools">
                    <select className="tx-filter" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department"><option value="">All departments</option><option>Income Tax</option><option>GST</option></select>
                    <select className="tx-filter" value={prio} onChange={(e) => setPrio(e.target.value)} aria-label="Priority"><option value="">All priorities</option><option>Critical</option><option>High</option><option>Normal</option></select>
                    <select className="tx-filter" value={stat} onChange={(e) => setStat(e.target.value)} aria-label="Status"><option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
                  </div>
                  <div className="tx-table-wrap"><table><thead><tr><th>Client / Case ID</th><th>Department</th><th>Section</th><th>Deadline</th><th>Priority</th><th>Status</th></tr></thead><tbody>
                    {rows.map((x, k) => <tr key={x.id} onClick={() => go('case', x.id)} style={{ cursor: 'pointer' }}><td><div className="tx-client"><div className="tx-clientmark" style={{ background: MARKS[k % 5][0], color: MARKS[k % 5][1] }}>{initials(x.client)}</div><div><b>{x.client}</b><small>{x.ref || x.id}</small></div></div></td><td>{x.dept}</td><td>{x.section}</td><td className={daysLeft(x.deadline) <= 3 && !DONE.includes(x.status) ? 'tx-deadline' : ''}>{fmtDate(x.deadline)}</td><td>{pill(x.priority)}</td><td className="tx-status">{x.status}</td></tr>)}
                    {!rows.length && <tr><td colSpan={6}>{loading ? 'Loading notices…' : loadError ? `Could not load notices: ${loadError}` : notices.length ? 'No notices match these filters.' : <>No notices yet. Register one, or <button className="tx-textlink" onClick={() => importCases(SEED).then(() => toast('Sample cases loaded')).catch((e) => toast(`Not loaded: ${e?.message || e}`))}>load the 5 sample cases</button>.</>}</td></tr>}
                  </tbody></table></div>
                </section>
                <div className="tx-rightcol">
                  <section className="tx-panel"><div className="tx-panel-head"><div><h3>Upcoming deadlines</h3><p>Prioritise what needs attention next</p></div></div><div className="tx-deadline-list">
                    {deadlines.map((x) => { const d = daysLeft(x.deadline); const dt = new Date(`${x.deadline}T00:00:00`); return <div className="tx-deadline-item" key={x.id} onClick={() => go('case', x.id)} style={{ cursor: 'pointer' }}><div className="tx-datebox"><b>{dt.getDate()}</b><small>{dt.toLocaleString('en-GB', { month: 'short' })}</small></div><div className="tx-detail"><b>{x.client}</b><small>{x.dept} · {x.section}</small></div><span className="tx-days" style={d > 3 ? { color: '#a66b22' } : undefined}>{d < 0 ? `${-d} days overdue` : `${d} days`}</span></div>; })}
                    {!deadlines.length && <p className="tx-sub">Nothing due.</p>}
                  </div></section>
                  <section className="tx-panel"><div className="tx-panel-head"><div><h3>Workspace activity</h3><p>Recent case events</p></div></div><div className="tx-activity">
                    {activity.map((a, k) => <div className="tx-activity-row" key={k}><div className="tx-activity-dot">✓</div><div><b>{a.text}</b><small>{a.client} · {ago(a.at)}</small></div></div>)}
                  </div></section>
                </div>
              </div>
              <div className="tx-bottom-note"><span>✦</span><span><strong>Rules-first by design.</strong> Helm separates verified facts from AI inferences, writes missing evidence as "to be furnished", and blocks approval until every rule of the section holds. Final legal and factual decisions remain with the authorised tax professional.</span></div>
            </section>}

            {page === 'case' && n && <section className="tx-page tx-active">
              <div className="tx-pagehead"><div><div className="tx-eyebrow">Notice investigation · {n.ref || n.id}</div><h1>{n.client}</h1><p>{n.dept} · Notice under Section {n.section} · {n.period}</p></div><div className="tx-actions"><button className="tx-btn" onClick={() => go('dashboard')}>← Back to register</button><button className="tx-btn tx-primary" disabled={!!busy || !!n.working || !!n.approval || SUBMITTED.includes(n.status)} onClick={() => generate(n)}>{busy === 'draft' ? 'Drafting…' : n.draft ? '↻ Rebuild AI draft' : '✦ Generate AI draft'}</button></div></div>
              <div className="tx-case-hero"><div>{pill(n.priority)}<h3 className="tx-case-title">{n.title}</h3><div className="tx-sub">Notice received {n.received} · {n.din ? `DIN ${n.din}` : 'DIN not captured'}</div><div className="tx-case-meta"><span>Response deadline<b>{fmtDate(n.deadline)}</b></span><span>Assigned CA<b>{n.assignedCA}</b></span><span>Case status<b>{n.status}</b></span><span>Rule check<b>{n.draft ? `${n.draft.checks.filter((c) => c.ok).length}/${n.draft.checks.length} matched` : 'No draft yet'}</b></span></div></div><div style={{ textAlign: 'right' }}><div className="tx-sub">TIME REMAINING</div><div className="tx-countdown" style={{ color: !SUBMITTED.includes(n.status) && daysLeft(n.deadline) <= 3 ? '#b84c47' : '#a66b22' }}>{SUBMITTED.includes(n.status) ? 'Reply filed' : daysLeft(n.deadline) < 0 ? 'Overdue' : `${String(daysLeft(n.deadline)).padStart(2, '0')} days`}</div><div className="tx-sub">Deadline requires verification</div></div></div>
              {n.working && <div className="tx-evidence" role="status" data-testid="working" style={{ marginBottom: 10 }}>✦ {n.working}… the AI is writing; this page updates itself.</div>}
              <div className="tx-tabs" role="tablist">{TABS.map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tx-active' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
              <CycleTimeline n={n} /><div className="tx-case-body">{caseTab}</div>
            </section>}

            {page === 'ai' && <section className="tx-page tx-active">
              <div className="tx-panel tx-chat-box"><ChatScreen embedded /></div>
            </section>}
            {page !== 'ai' && ASSIST.some((a) => a[0] === page) && <section className="tx-page tx-active tx-assist">
              <div className="tx-pagehead"><div><div className="tx-eyebrow">Your AI assistant</div><h1>{ASSIST.find((a) => a[0] === page)?.[2]}</h1></div></div>
              {page === 'computer' && <><div className="tx-panel" style={{ padding: 20, marginBottom: 16 }}><div className="tx-eyebrow">Research</div><h3 style={{ margin: '4px 0 12px' }}>What should Helm look into?</h3>
                <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={async (e) => { e.preventDefault(); const v = research.trim(); const url = /^https?:\/\//.test(v) ? v : `https://www.google.com/search?q=${encodeURIComponent(v || 'income tax notice section 142(1)')}`; try { const b = await store.createBrowser(url, 'browser'); toast('Browser session started'); store.open?.({ type: 'browser', browser: b }); } catch (err: any) { toast(err?.message || 'Could not start a browser session'); } }}>
                  <input className="tx-search" style={{ flex: 1, minWidth: 220 }} aria-label="Research a section, client or URL" placeholder="A section, rule, portal page or URL…" value={research} onChange={(e) => setResearch(e.target.value)} /><button className="tx-btn tx-primary" type="submit">Research ↗</button></form>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>{['https://www.incometaxindia.gov.in', 'https://cbic-gst.gov.in', 'Section 142(1) Income-tax Act', 'Section 73 CGST Act DRC-06'].map((x) => <button key={x} className="tx-btn" style={{ minHeight: 30, padding: '4px 10px' }} onClick={() => setResearch(x)}>{x.replace(/^https:\/\/(www\.)?/, '')}</button>)}</div></div>
                <div className="tx-panel" style={{ padding: 20, marginBottom: 16 }}><h3 style={{ margin: '0 0 8px' }}>Browser sessions</h3>
                  {(store.workspace?.browsers || []).slice(0, 10).map((b: any) => <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 0', borderTop: '1px solid #f0efeb' }}><div style={{ minWidth: 0 }}><b style={{ fontSize: 12 }}>{b.title || b.url || 'Browser session'}</b><small style={{ display: 'block', color: '#5f6861', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.mode === 'desktop' ? 'Computer' : 'Browser'} · {b.status} · {b.url}</small></div><button className="tx-btn" onClick={() => store.open?.({ type: 'browser', browser: b })}>Open</button></div>)}
                  {!(store.workspace?.browsers || []).length && <small style={{ color: '#5f6861' }}>No browser sessions yet. Research above, or ask Helm in chat to open a page.</small>}</div>
                <ComputerScreen /></>}
              {page === 'activity' && <><div className="tx-panel" style={{ padding: 20, marginBottom: 16 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Chat sessions</h3>
                <button className="tx-btn" onClick={async () => { const id = await store.newThread?.({ name: `Session ${(store.threads || []).filter((t: any) => !t.archived).length + 1}`, select: true }); if (id) go('ai'); }}>＋ New session</button></div>
                {(store.threads || []).filter((t: any) => !t.archived).slice().sort((x: any, y: any) => String(y.updatedAt || '').localeCompare(String(x.updatedAt || ''))).slice(0, 12).map((t: any) => { const lastMsg = [...(t.messages || [])].reverse().find((m: any) => m.text);
                  return <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 0', borderTop: '1px solid #f0efeb' }}><div style={{ minWidth: 0 }}><b style={{ fontSize: 12 }}>{t.name || 'Chat session'}{t.id === store.threadId ? ' · current' : ''}</b><small style={{ display: 'block', color: '#5f6861', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(lastMsg?.text || 'No messages yet').slice(0, 140)}</small></div><button className="tx-btn" onClick={() => { store.setThreadId(t.id); go('ai'); }}>Open</button></div>; })}
                {!(store.threads || []).length && <small style={{ color: '#5f6861' }}>No chat sessions yet.</small>}</div>
                <ActivityScreen /></>}
              {page === 'workflows' && <PlaybooksScreen />}
              {page === 'tasks' && <><TasksScreen /><GoalsScreen /></>}
              {page === 'library' && <FilesScreen />}
              {page === 'apps' && <AppsScreen />}
              {page === 'settings' && <><MyFeedback /><MemoryScreen /><AccountData toast={toast} /></>}
            </section>}

            {page === 'clients' && <ClientsPage toast={toast} />}
            {page === 'compliance' && <CompliancePage toast={toast} />}
            {page === 'audits' && <AuditsPage toast={toast} />}
            {page === 'tax' && <ComputationPage toast={toast} />}
            {page === 'advance' && <AdvancePage toast={toast} />}
            {page === 'verification' && <VerificationPage toast={toast} notices={notices} open={(id, t) => go('case', id, t)} />}
            {page === 'reports' && <ReportsPage toast={toast} role={role} open={(id) => go('case', id)} />}
            {page === 'catalog' && <WorkflowsPage toast={toast} />}
            {page === 'approvals' && <section className="tx-page tx-active">
              <div className="tx-pagehead"><div><div className="tx-eyebrow">Professional oversight</div><h1>Review &amp; Approval</h1><p>Drafts that match every rule wait here for your approval. Drafts that could not be fixed by rebuilding need your input.</p></div></div>
              <div className="tx-panel"><div className="tx-table-wrap"><table><thead><tr><th>Client / Case ID</th><th>Section</th><th>Rule check</th><th>Attempts</th><th>Deadline</th><th>Status</th><th></th></tr></thead><tbody>
                {review.map((x) => <tr key={x.id}><td><div className="tx-client"><div className="tx-clientmark">{initials(x.client)}</div><div><b>{x.client}</b><small>{x.ref || x.id}</small></div></div></td><td>{x.dept} · {x.section}</td><td>{x.draft ? `${x.draft.checks.filter((c) => c.ok).length}/${x.draft.checks.length}` : '—'}</td><td>{x.draft?.attempts.length || 0}</td><td>{fmtDate(x.deadline)}</td><td><span className={`tx-pill ${x.status === 'Pending approval' ? 'tx-normal' : 'tx-high'}`}>{x.status}</span></td><td><button className="tx-btn tx-primary" onClick={() => go('case', x.id, x.status === 'Pending approval' ? 'approval' : 'draft')}>Review →</button></td></tr>)}
                {!review.length && <tr><td colSpan={7}>Nothing waiting. Generate a draft from any notice to start.</td></tr>}
              </tbody></table></div></div>
            </section>}
          </div>
        </main>
      </div>
      <nav className="tx-mobile-nav"><button className={page === 'dashboard' ? 'tx-active' : ''} onClick={() => go('dashboard')}><span>▣</span>Notices</button><button className={page === 'case' ? 'tx-active' : ''} onClick={() => go('case', n?.id)}><span>⌕</span>Investigate</button><button className={page === 'approvals' ? 'tx-active' : ''} onClick={() => go('approvals')}><span>◉</span>Approval</button><button className={page === 'ai' ? 'tx-active' : ''} onClick={() => go('ai')}><span>✳</span>AI</button><button onClick={() => setModal(true)}><span>＋</span>New</button><label className="tx-more"><span>☰</span>More<select aria-label="More pages" value="" onChange={(e) => go(e.target.value as Page)}><option value="" disabled>Go to…</option>{[['guide', 'Start here: guide'], ['overview', 'Overview'], ['activity', 'Activity & History'], ['workflows', 'Playbooks'], ['catalog', 'Notice workflows'], ['clients', 'Clients'], ['library', 'Documents'], ['tax', 'Tax Computation'], ['advance', 'Advance Tax'], ['verification', 'Tax Verification'], ['compliance', 'Compliance calendar'], ['audits', 'Tax audits'], ['reports', 'Reports & Export'], ['computer', 'Browser & computer'], ['apps', 'Connectors & apps'], ['settings', 'Memory & settings']].map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label></nav>
      <div className={`tx-overlay${modal ? ' tx-show' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setModal(false); }}>
        <form className="tx-modal" ref={formRef} onSubmit={(e) => { e.preventDefault(); register(e.currentTarget); }}>
          <h3>{linkTo ? `Register follow-up notice for ${linkTo.ref}` : 'Register a new notice'}</h3><p>Upload a file (PDF, text or image), paste the notice text, or send it in chat with “run NR1”. Helm reads it and fills the form.</p>
          <div className="tx-drop">＋<br /><b style={{ fontSize: 12 }}>Choose a notice file</b><br /><small style={{ fontSize: 10 }}>PDF, text or image — Helm reads it and fills the form</small><br /><input type="file" name="file" accept=".pdf,.txt,image/*" aria-label="Notice file" onChange={(e) => { const fl = e.currentTarget.files?.[0]; if (fl) readNotice({ file: fl }); }} />
            <details style={{ marginTop: 6 }}><summary style={{ fontSize: 11, cursor: 'pointer' }}>…or paste the notice text</summary><textarea name="noticeText" rows={4} aria-label="Notice text" style={{ width: '100%' }} /><button type="button" className="tx-btn" onClick={() => { const t = String((formRef.current?.elements as any)?.noticeText?.value || '').trim(); if (t) readNotice({ text: t }); else toast('Paste the notice text first'); }}>Read text</button></details></div>
          {reading && <p role="status" className="tx-sub">{reading}</p>}
          {intake && <div className="tx-panel" style={{ padding: 12, margin: '8px 0' }} data-testid="intake">
            <b style={{ fontSize: 12 }}>Helm read: </b><span style={{ fontSize: 12 }}>{intake.summary}</span>
            {intake.flags.length > 0 && <ul style={{ margin: '6px 0', paddingLeft: 18, fontSize: 11, color: '#a3412c' }} aria-label="Warnings">{intake.flags.map((fl: string) => <li key={fl}>{fl}</li>)}</ul>}
            <div style={{ fontSize: 11, marginTop: 6 }}>Before saving, check against the original notice:</div>
            {([['identity', 'Taxpayer identity (name, PAN / GSTIN) is our client'], ['authenticity', 'The notice is genuine (DIN / reference checked on the portal)'], ['dates', 'Notice date and response deadline are correct']] as const).map(([k, label]) => <label key={k} style={{ display: 'block', fontSize: 11 }}><input type="checkbox" checked={confirm[k]} onChange={(e) => { const v = e.currentTarget.checked; setConfirm((c) => ({ ...c, [k]: v })); }} /> {label}</label>)}
          </div>}
          <div className="tx-form">
            <label>Client<input name="client" required /></label>
            <label>Notice type<select name="pack" key={intake?.packValue || 'manual'} defaultValue={intake?.packValue || undefined}>{Object.entries(PACKS).map(([k, p]) => <option key={k} value={k}>{k.split('|')[0]} · Section {p.key}</option>)}{intake?.packValue && !PACKS[intake.packValue] && <option value={intake.packValue}>{intake.packValue.replace('|', ' · Section ')} (no rule pack)</option>}</select></label>
            <label>DIN / reference<input name="din" placeholder="As printed on the notice" /></label>
            <label>AY / tax period<input name="period" required placeholder="AY 2025-26 or FY 2023-24" /></label>
            <label>Response deadline<input name="deadline" type="date" required /></label>
            <label>Priority<select name="priority" defaultValue="Normal"><option>Critical</option><option>High</option><option>Normal</option></select></label>
            <label className="tx-wide">Subject<input name="title" placeholder="What the notice is about" /></label>
            <label className="tx-wide">Points raised (one per line)<textarea name="issues" rows={3} required /></label>
          </div>
          <div className="tx-modal-actions"><button type="button" className="tx-btn" onClick={() => { setModal(false); setLinkTo(null); resetIntake(); formRef.current?.reset(); }}>Cancel</button><button className="tx-btn tx-primary" disabled={!!reading}>Continue →</button></div>
        </form>
      </div>
      {page === 'case' && n && <Assistant key={n.id} n={n} onNotice={putNotice} toast={toast} />}
      <FeedbackLauncher page={page} open={feedback} setOpen={setFeedback} onGuide={() => go('guide')} />
      {page !== 'case' && page !== 'ai' && <GlobalDock onOpenChat={() => go('ai')} toast={toast} />}
      {team && <Team onClose={() => setTeam(false)} toast={toast} />}
      <Details />
      <div className="tx-toast" style={{ opacity: toastMsg || store.toast ? 1 : 0 }} role="status">{toastMsg || store.toast}</div>
    </div>
  );
}

type Alert = { id: string; title: string; body: string; read: boolean; noticeId?: string; createdAt: string };
/** Top-bar alerts (CA-12): case events and deadline reminders from /v1/notifications. */
function Bell({ open }: { open: (noticeId: string) => void }) {
  const [list, setList] = useState([] as Alert[]); const [show, setShow] = useState(false);
  const load = () => api.get<{ notifications: Alert[] }>('/v1/notifications').then((r) => setList(r.notifications.slice(0, 30))).catch(() => {});
  useEffect(() => { void load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, []);
  const unread = list.filter((x) => !x.read).length;
  const pick = (a: Alert) => { setShow(false); if (!a.read) void api.patch(`/v1/notifications/${a.id}/read`, {}).then(load); if (a.noticeId) open(a.noticeId); };
  return <div style={{ position: 'relative' }}>
    <button className="tx-iconbtn" aria-label={`Alerts${unread ? `, ${unread} unread` : ''}`} aria-expanded={show} onClick={() => { setShow(!show); if (!show) void load(); }}>🔔{unread > 0 && <i className="tx-dot"></i>}</button>
    {show && <div className="tx-alerts" role="dialog" aria-label="Alerts">
      <div className="tx-alerts-head"><b>Alerts</b>{unread > 0 && <button className="tx-textlink" onClick={() => void api.post('/v1/notifications/read-all', {}).then(load)}>Mark all read</button>}</div>
      {list.length ? list.map((a) => <button key={a.id} className={`tx-alert${a.read ? '' : ' tx-unread'}`} onClick={() => pick(a)}><b>{a.title}</b><small>{a.body}</small><small className="tx-alert-time">{new Date(a.createdAt).toLocaleString()}</small></button>) : <p className="tx-alerts-empty">No alerts yet. Deadlines, client uploads, drafts and approvals show up here.</p>}
    </div>}
  </div>;
}

/** Feedback for users and judges (CA-14), same dialog and API as the real-estate workspace, plus the way back to the guide. */
export function FeedbackLauncher({ page, open, setOpen, onGuide }: { page: string; open: boolean; setOpen: (v: boolean) => void; onGuide: () => void }) {
  return <div className="re21" style={{ minHeight: 0, background: 'transparent' }}>
    <button className="fb-launch tx-fb-launch" onClick={() => setOpen(true)} aria-label="Send feedback">✎ Feedback</button>
    {page !== 'guide' && <button className="fb-launch tx-fb-launch tx-tour-launch" onClick={onGuide}>? Guide</button>}
    <FeedbackDialog open={open} onClose={() => setOpen(false)} page={page} />
  </div>;
}
