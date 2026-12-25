// NOT USED: old real-estate page, not part of the tax app or its build. Listings are invented samples; replace the Unsplash photos before any use.
// @ts-nocheck
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { lazyRetry } from '../AppErrors';
const GodsEyeMap = lazyRetry(() => import('./GodsEyeMap')); // broker only; keeps the map library out of the main bundle
// Approvals waiting on a person: the API saves them as awaiting_review (older rows: pending / approval_required).
const isOpenApproval = (a:any) => ['awaiting_review','pending','approval_required'].includes(String(a?.status||'').toLowerCase());
const LiveAgentPanel = lazyRetry(() => import('./LiveAgentPanel'));
import { useStore } from '../store';
import { api } from '../api';
import ChatScreen from '../Chat';
import { UiCardView } from '../GenerativeCards';
import { AssistantMarkdown } from '../markdown';
import { RE_WORKFLOWS, WF_GROUPS, stepKind, stepText, type Wf } from './workflowCatalog';
import { FeedbackDialog, GuideTour } from './Feedback';

type Role = 'agent' | 'broker';
type PageId = 'overview'|'leads'|'properties'|'deals'|'marketing'|'workflows'|'calendar'|'team'|'documents'|'reports'|'identity'|'aiworkspace'|'chatactivity'|'browser'|'apps'|'management';

const agentNav: {id:PageId; icon:string; label:string}[] = [
  {id:'overview', icon:'⌂', label:'My Dashboard'},
  {id:'leads', icon:'♙', label:'Leads & Clients'},
  {id:'properties', icon:'▧', label:'Properties'},
  {id:'deals', icon:'↗', label:'My Deals'},
  {id:'marketing', icon:'✳', label:'Listing Marketing'},
  {id:'workflows', icon:'⌘', label:'Follow-ups & Tasks'},
  {id:'calendar', icon:'▦', label:'Visits & Calendar'},
  {id:'team', icon:'♧', label:'Team & Support'},
  {id:'documents', icon:'▤', label:'Documents'},
  {id:'reports', icon:'◫', label:'My Performance'},
  {id:'identity', icon:'✧', label:'Identity'},
  {id:'aiworkspace', icon:'✳', label:'AI workspace'},
  {id:'chatactivity', icon:'◷', label:'Chat activity'},
  {id:'browser', icon:'◎', label:'Browser & research'},
  {id:'apps', icon:'⌘', label:'Connectors & apps'},
  {id:'management', icon:'⚙', label:'Workspace management'},
];
const brokerNav: {id:PageId; icon:string; label:string}[] = [
  {id:'overview', icon:'⌂', label:'Overview'},
  {id:'leads', icon:'♙', label:'Leads & Organisation / contacts'},
  {id:'properties', icon:'▧', label:'Properties'},
  {id:'deals', icon:'↗', label:'Deals & Sales'},
  {id:'marketing', icon:'✳', label:'Marketing'},
  {id:'workflows', icon:'⌘', label:'Workflows'},
  {id:'calendar', icon:'▦', label:'Calendar & Visits'},
  {id:'team', icon:'♧', label:'Leadership & Partners'},
  {id:'documents', icon:'▤', label:'Documents'},
  {id:'reports', icon:'◫', label:'Reports & Finance'},
  {id:'identity', icon:'✧', label:'Identity'},
  {id:'aiworkspace', icon:'✳', label:'AI workspace'},
  {id:'chatactivity', icon:'◷', label:'Chat activity'},
  {id:'browser', icon:'◎', label:'Browser & research'},
  {id:'apps', icon:'⌘', label:'Connectors & apps'},
  {id:'management', icon:'⚙', label:'Workspace management'},
];

function fmtDate(d:any){ if(!d) return '-'; const dt=new Date(d); return Number.isNaN(dt.getTime())?String(d):dt.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); }
function fmtTime(d:any){ if(!d) return ''; const dt=new Date(d); return Number.isNaN(dt.getTime())?'':dt.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); }
function money(v:any){ const n=Number(v||0); if(!n) return 'AED 0'; return 'AED ' + n.toLocaleString(); }
function ago(d:any){ if(!d) return ''; const ms=Date.now()-new Date(d).getTime(); if(Number.isNaN(ms)) return ''; const m=Math.floor(ms/60000); if(m<60) return `${m}m ago`; const h=Math.floor(m/60); if(h<24) return `${h}h ago`; const days=Math.floor(h/24); return `${days}d ago`; }

function IdentityEditor({store,toast}:{store:any;toast:(m:string)=>void}) {
  const [name,setName]=useState(store.agent?.identity?.name || 'Avery');
  const [pov,setPov]=useState(store.agent?.identity?.pov || '');
  const [tone,setTone]=useState(store.agent?.identity?.tone || 'warm');
  useEffect(()=>{ setName(store.agent?.identity?.name || 'Avery'); setPov(store.agent?.identity?.pov || ''); setTone(store.agent?.identity?.tone || 'warm'); },[store.agent?.identity?.name, store.agent?.identity?.pov, store.agent?.identity?.tone]);
  const save = async () => { try { await store.saveIdentity({name,pov,tone}); toast('Identity saved.'); } catch(e:any){ toast(e?.message||'Could not save identity.'); } };
  return <div style={{display:'grid',gap:10}}>
    <label style={{fontSize:11,color:'#777'}}>Assistant name<input className="search" style={{width:'100%',marginTop:6}} value={name} onChange={e=>setName(e.target.value)} /></label>
    <label style={{fontSize:11,color:'#777'}}>Tone<select className="search" style={{width:'100%',marginTop:6}} value={tone} onChange={e=>setTone(e.target.value)}><option value="warm">Warm</option><option value="direct">Direct</option><option value="professional">Professional</option></select></label>
    <label style={{fontSize:11,color:'#777'}}>Point of view / instructions<textarea className="search" style={{width:'100%',marginTop:6,minHeight:110}} value={pov} onChange={e=>setPov(e.target.value)} /></label>
    <div className="actions"><button className="btn" onClick={save}>Save identity</button></div>
  </div>;
}

// M28 broker map: Web Mercator placement of listing areas; tiles only when the server configures MAP_TILE_URL (otherwise a plain backdrop).
function AreaMap({ areas, map }: { areas: any[]; map?: { tileUrl: string | null; attribution: string } }) {
  const pts = areas.filter((a: any) => a.point);
  if (!pts.length) return null;
  const W = 640, H = 300, merc = (lat: number, lng: number, z: number) => { const s = 256 * 2 ** z, r = lat * Math.PI / 180; return [(lng + 180) / 360 * s, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * s]; };
  let z = 14; for (; z > 8; z--) { const xy = pts.map((p: any) => merc(p.point.lat, p.point.lng, z)); const xs = xy.map(v => v[0]), ys = xy.map(v => v[1]); if (Math.max(...xs) - Math.min(...xs) < W - 120 && Math.max(...ys) - Math.min(...ys) < H - 90) break; }
  const xy = pts.map((p: any) => merc(p.point.lat, p.point.lng, z)); const cx = (Math.max(...xy.map(v => v[0])) + Math.min(...xy.map(v => v[0]))) / 2, cy = (Math.max(...xy.map(v => v[1])) + Math.min(...xy.map(v => v[1]))) / 2;
  const ox = cx - W / 2, oy = cy - H / 2, max = Math.max(1, ...pts.map((p: any) => p.activeLeads));
  const tiles: [number, number][] = []; if (map?.tileUrl) for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + W) / 256); tx++) for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + H) / 256); ty++) tiles.push([tx, ty]);
  const off = areas.filter((a: any) => !a.point).map((a: any) => a.area);
  return <div id="area-map" style={{ margin: '4px 0 10px' }}>
    <div role="img" aria-label={`Map of ${pts.length} listing areas with lead demand`} style={{ position: 'relative', width: W, maxWidth: '100%', height: H, overflow: 'hidden', borderRadius: 14, border: '1px solid #e3dbe4', background: 'linear-gradient(160deg,#eef3f6,#f6f1f7)' }}>
      {tiles.map(([tx, ty]) => <img key={`${tx}-${ty}`} alt="" src={map!.tileUrl!.replace('{z}', String(z)).replace('{x}', String(tx)).replace('{y}', String(ty))} style={{ position: 'absolute', left: tx * 256 - ox, top: ty * 256 - oy, width: 256, height: 256 }} />)}
      {pts.map((p: any, i: number) => { const [x, y] = xy[i], d = 14 + Math.round(26 * p.activeLeads / max); return <div key={p.area} title={`${p.area}: ${p.activeLeads} active leads, ${p.available}/${p.listings} available`} style={{ position: 'absolute', left: x - ox - d / 2, top: y - oy - d / 2, width: d, height: d, borderRadius: '50%', background: 'rgba(120,70,150,.55)', border: '2px solid #fff', boxShadow: '0 1px 4px rgba(0,0,0,.25)' }} />; })}
      {(() => { const placed: number[][] = []; // labels: nudge down until they no longer overlap an earlier one; a leader line keeps them tied to their dot
        return pts.map((p: any, i: number) => ({ p, x: xy[i][0] - ox, y: xy[i][1] - oy })).sort((u, v) => u.y - v.y || u.x - v.x).map(({ p, x, y }) => {
          const text = `${p.area} · ${p.activeLeads} lead${p.activeLeads === 1 ? '' : 's'}`, w = text.length * 5.6 + 12, lx = Math.min(x + 14, W - w - 4);
          let ly = y - 8; for (let k = 0; k < 12 && placed.some(([a, b, c]) => lx < a + c && a < lx + w && Math.abs(ly - b) < 17); k++) ly += 17;
          placed.push([lx, ly, w]);
          return <span key={p.area + '-l'} style={{ position: 'absolute', left: lx, top: ly, whiteSpace: 'nowrap', fontSize: 10, fontWeight: 600, background: 'rgba(255,255,255,.9)', padding: '1px 5px', borderRadius: 6, borderLeft: ly !== y - 8 ? '2px solid rgba(120,70,150,.55)' : undefined }}>{text}</span>; }); })()}
      {tiles.length > 0 && <small style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 9, background: 'rgba(255,255,255,.8)', padding: '0 4px' }}>{map!.attribution}</small>}
    </div>
    {off.length > 0 && <small style={{ fontSize: 10, color: '#777' }}>Not on the map (unknown location): {off.join(', ')}</small>}
  </div>;
}

export default function Workspace() {
  const store = useStore() as any;
  const role: Role = store.workspaceRole === 'broker' ? 'broker' : 'agent';
  const broker = role === 'broker';
  const nav = broker ? brokerNav : agentNav;
  const [page, setPage] = useState<PageId>('overview');
  // Guided tour (starts once per role on first sign-in) and the feedback popup.
  const [tourStep, setTourStep] = useState(-1); const [fbOpen, setFbOpen] = useState(false);
  useEffect(() => { if (!localStorage.getItem(`helm.tour.done.${broker ? 'broker' : 'agent'}`)) { const t = setTimeout(() => setTourStep(0), 900); return () => clearTimeout(t); } }, [broker]);
  const [sideOpen, setSideOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  // Notifications: real list + optional desktop alerts (native toasts on Windows/macOS while Helm is open).
  // shortcut: polls every 30s and needs an open tab; background Web Push needs a service worker + VAPID keys.
  const [notifs, setNotifs] = useState<any[]>([]); const [notifOpen, setNotifOpen] = useState(false);
  const [desktopAlerts, setDesktopAlerts] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('helm.desktopAlerts') === 'on');
  const seenNotifs = useRef<Set<string> | null>(null);
  useEffect(() => {
    let stop = false;
    const load = async () => { try { const r = await api.get<any>('/v1/notifications'); if (stop) return; const list = r.notifications || [];
      if (seenNotifs.current && desktopAlerts) for (const n of list.filter((x:any)=>!x.read && !seenNotifs.current!.has(x.id)).slice(0, 3)) new Notification(n.title, { body: n.body, tag: n.id });
      seenNotifs.current = new Set(list.map((x:any)=>x.id)); setNotifs(list); } catch {} };
    void load(); const t = setInterval(load, 30_000); return () => { stop = true; clearInterval(t); };
  }, [desktopAlerts]);
  useEffect(() => {
    if (!notifOpen) return;
    const close = (e: MouseEvent) => { const t = e.target as HTMLElement | null; if (!t?.closest?.('.notif-wrap')) setNotifOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [notifOpen]);
  const unread = notifs.filter((n:any)=>!n.read);
  const readNotif = async (id?: string) => { try { if (id) await api.patch(`/v1/notifications/${id}/read`, {}); else await api.post('/v1/notifications/read-all', {}); setNotifs(ns => ns.map((n:any)=> !id || n.id===id ? { ...n, read: true } : n)); } catch {} };
  const toggleDesktopAlerts = async () => {
    if (typeof Notification === 'undefined') return toast('This browser does not support desktop notifications.');
    if (desktopAlerts) {
      localStorage.setItem('helm.desktopAlerts', 'off'); setDesktopAlerts(false);
      try { const sub = await (await navigator.serviceWorker?.getRegistration('/sw.js'))?.pushManager.getSubscription(); if (sub) { await api.post('/v1/notifications/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch {}
      return toast('Desktop alerts off.');
    }
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') return toast('Desktop alerts are blocked in your browser settings.');
    localStorage.setItem('helm.desktopAlerts', 'on'); setDesktopAlerts(true);
    // Background push (works with Helm closed) when the server has VAPID keys; otherwise alerts only while Helm is open.
    let background = false;
    try {
      const { publicKey } = await api.get<{ publicKey: string | null }>('/v1/notifications/push/key');
      if (publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4)), c => c.charCodeAt(0));
        const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await api.post('/v1/notifications/push/subscribe', sub.toJSON()); background = true;
      }
    } catch {}
    toast(background ? 'Desktop alerts on, also while Helm is closed.' : 'Desktop alerts on (while Helm is open).');
  };
  useEffect(() => {
    if (!userMenuOpen) return;
    const close = (e: MouseEvent) => { const t = e.target as HTMLElement | null; if (!t?.closest?.('.usermenu-wrap')) setUserMenuOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [userMenuOpen]);
  const [aiQ, setAiQ] = useState('');
  const [dockSize,setDockSize]=useState(()=>{ try { const v=JSON.parse(localStorage.getItem('helm.aiDock.size')||''); const w=Number(v?.w), h=Number(v?.h); return {w:Number.isFinite(w)?Math.min(1400,Math.max(360,w)):520,h:Number.isFinite(h)?Math.min(1100,Math.max(420,h)):760}; } catch { return {w:520,h:760}; } });
  useEffect(()=>{ try { localStorage.setItem('helm.aiDock.size', JSON.stringify(dockSize)); } catch {} },[dockSize]);
  const dockResize = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const startX=e.clientX, startY=e.clientY, startW=dockSize.w, startH=dockSize.h;
    const onMove=(ev:MouseEvent)=>{ const maxW=Math.max(360, window.innerWidth-24); const maxH=Math.max(420, window.innerHeight-110); setDockSize({ w: Math.min(maxW, Math.max(360, startW + (startX-ev.clientX))), h: Math.min(maxH, Math.max(420, startH + (startY-ev.clientY))) }); };
    const onUp=()=>{ window.removeEventListener('mousemove',onMove); window.removeEventListener('mouseup',onUp); };
    window.addEventListener('mousemove',onMove); window.addEventListener('mouseup',onUp);
  };
  const thread = (store.threads || []).find((t:any)=>t.id === store.threadId) || (store.threads || [])[0];
  const chatMsgs = (thread?.messages || []).filter((m:any)=> (m.role==='user'||m.role==='assistant') && (m.text || m.role==='user' || m.cards?.length)).slice(-12);
  const aiBusy = !!store.aiBusy;
  const askAi = async (q?: string) => {
    const text = String(q ?? aiQ ?? '').trim();
    if (!text) return;
    setAiQ('');
    try {
      if (typeof store.sendMessage === 'function') await Promise.resolve(store.sendMessage(text));
      else toast('Chat is not ready yet.');
    } catch (e:any) {
      toast(e?.message || 'Could not send message.');
    }
  };
  const name = store.agent?.name || store.workspace?.user?.name || (broker ? 'Alex Lawrence' : 'Alex Morgan');
  const initials = name.split(/\s+/).filter(Boolean).slice(0,2).map((s:string)=>s[0]?.toUpperCase()).join('') || (broker ? 'AL' : 'AM');

  const [leads,setLeads]=useState<any[]>([]);
  const [properties,setProperties]=useState<any[]>([]);
  const [deals,setDeals]=useState<any[]>([]);
  const [team,setTeam]=useState<any[]>([]);
  const [events,setEvents]=useState<any[]>([]);
  const [activity,setActivity]=useState<any[]>([]);
  const [workflows,setWorkflows]=useState<any[]>([]);
  const [wfGroup,setWfGroup]=useState('All'); const [wfOpen,setWfOpen]=useState<Wf|null>(null); const [wfInput,setWfInput]=useState(''); const [wfSaving,setWfSaving]=useState(false);
  const [opsCat,setOpsCat]=useState<Record<string,string[]>>({}); const [cases,setCases]=useState<any[]>([]);
  // N1-N36 run on the server: its playbook step titles replace the planned text, so the sheet shows exactly what runs.
  const wfList = useMemo(()=>RE_WORKFLOWS.filter(w=>w.role==='both'||w.role===(broker?'broker':'agent')).map(w=>opsCat[w.code] ? { ...w, status:'ready' as const, needsLead: opsCat[w.code][0]==='Open the case', steps: opsCat[w.code].map(t=>t.startsWith('Approve: ')?'⛔ '+t.slice(9):t) } : w),[broker,opsCat]);

  const loadAll = async () => {
    try {
      const [l,p,d,t,c,a] = await Promise.all([
        api.get<any>('/v1/re/leads').catch(()=>({leads:[]})),
        api.get<any>('/v1/re/properties').catch(()=>({properties:[]})),
        api.get<any>('/v1/re/deals').catch(()=>({deals:[],stats:{}})),
        api.get<any>('/v1/re/team').catch(()=>({members:[]})),
        api.get<any>('/v1/calendar/events').catch(()=>({events:[]})),
        api.get<any>('/v1/activity').catch(()=>({entries:[]})),
      ]);
      setLeads(l.leads||[]); setProperties(p.properties||[]); setDeals(d.deals||[]); setTeam(t.members||[]); setEvents(c.events||[]); setActivity(a.entries||[]);
    } catch {}
  };
  const loadWorkflows = async () => { try { const r = await api.get<any>('/v1/playbooks'); setWorkflows(r.playbooks||r.items||r.workflows||[]); } catch { setWorkflows([]); } };
  // Apps page: the connector catalogue straight from the API (same endpoints as the settings screen).
  const [conns,setConns]=useState<any>({items:[],loading:false,busy:'',error:''});
  const loadConns = async (announce=false) => { setConns((c:any)=>({...c,loading:true,error:''})); try { const r:any = await api.get('/v1/connections/catalog'); setConns((c:any)=>({...c,items:Array.isArray(r?.items)?r.items:[],loading:false})); if (announce) toast('Connections refreshed.'); } catch(e:any){ setConns((c:any)=>({...c,loading:false,error:`Could not load connectors: ${e?.message||'request failed'}`})); } };
  const connectApp = async (c:any) => { setConns((x:any)=>({...x,busy:c.provider})); try { const r:any = await api.post(`/v1/connections/${encodeURIComponent(c.provider)}/start`,{}); if (r?.redirectUrl) { window.location.href = r.redirectUrl; return; } toast(`${c.name} connected.`); await loadConns(); } catch(e:any){ toast(e?.code==='composio_not_configured' ? `${c.name} needs its connector key (COMPOSIO_API_KEY) on the server first.` : `${c.name}: ${e?.message||'connection could not be started.'}`); } finally { setConns((x:any)=>({...x,busy:''})); } };
  const disconnectApp = async (c:any) => { if (!c.connection?.id) return; setConns((x:any)=>({...x,busy:c.provider})); try { await api.delete(`/v1/connections/${encodeURIComponent(c.connection.id)}`); toast(`${c.name} disconnected.`); await loadConns(); } catch(e:any){ toast(`${c.name}: ${e?.message||'could not disconnect.'}`); } finally { setConns((x:any)=>({...x,busy:''})); } };
  useEffect(()=>{ if (page==='apps') void loadConns(); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadOps = async () => { try { const [c, k] = await Promise.all([api.get<any>('/v1/re/ops/catalog'), api.get<any>('/v1/re/ops/cases')]); setOpsCat(Object.fromEntries((c.workflows||[]).map((w:any)=>[w.code, w.steps]))); setCases(k.cases||[]); } catch { /* catalog stays as planned */ } };
  // Reload after each assistant reply so leads created by chat workflows show up without a page refresh.
  useEffect(()=>{ if (!aiBusy) void loadAll(); },[aiBusy]);
  // Keep the newest dock reply in view when a message or its text arrives.
  const dockMsgs = useRef<any>(null); const lastMsg:any = chatMsgs[chatMsgs.length-1];
  useEffect(()=>{ const el = dockMsgs.current; if (el) el.scrollTop = el.scrollHeight; },[chatMsgs.length, lastMsg?.id, String(lastMsg?.text||'').length, aiBusy]);
  useEffect(()=>{ void loadWorkflows(); void loadOps(); },[]);

  const toast = (m:string) => { setToastMsg(m); window.setTimeout(()=>setToastMsg(''), 1800); };
  // M4 broker controls: lead automation settings (kill switch, send window, cap, assignment rules) + recent sends.
  const [leadCfg,setLeadCfg]=useState<any>(null);
  const [ruleDraft,setRuleDraft]=useState({keyword:'',assignedUserId:''});
  const loadLeadCfg = async () => { try { setLeadCfg(await api.get<any>('/v1/re/settings')); } catch {} };
  const OPEN_STAGES=['new','contacting','contacted','qualified','nurturing','viewing','offer','closing','dormant'];
  const INTENTS=['viewing','info','handoff','not_interested','bought_elsewhere','other'];
  const blankRule={event:'lead_created',source:'',keyword:'',stage:'qualified',intent:'viewing',action:'set_next_action',value:''};
  const [ruleForm,setRuleForm]=useState<any>(blankRule);
  const ruleText=(r:any)=>`When ${r.event==='lead_created'?'a lead is created':r.event==='stage_changed'?`stage becomes ${r.match?.stage}`:`a reply is "${String(r.match?.intent||'').replace('_',' ')}"`}${r.match?.source?` from ${r.match.source}`:''}${r.match?.keyword?` mentioning "${r.match.keyword}"`:''} → ${String(r.action).replace(/_/g,' ')}${r.action==='assign'?` to ${(leadCfg?.assignees||[]).find((a:any)=>a.userId===r.value)?.name||'me'}`:r.value?`: ${r.value}`:''}`;
  const addRule=async()=>{ const f=ruleForm; const match:any={}; if(f.event==='lead_created'){ if(f.source.trim()) match.source=f.source.trim(); if(f.keyword.trim()) match.keyword=f.keyword.trim(); } if(f.event==='stage_changed') match.stage=f.stage; if(f.event==='reply_intent') match.intent=f.intent;
    await saveLeadCfg({automationRules:[...(leadCfg.settings.automationRules||[]),{event:f.event,match,action:f.action,value:f.action==='take_over'?'':(f.action==='assign'?(f.value||'me'):f.value.trim())}]},'Rule added.'); setRuleForm(blankRule); };
  const [tplDraft,setTplDraft]=useState<{name:string;language:string}>({name:'',language:'en'});
  const [crmDraft,setCrmDraft]=useState('');
  const saveLeadCfg = async (patch:any, msg='Lead automation updated.') => { try { setLeadCfg(await api.patch<any>('/v1/re/settings', patch)); toast(msg); } catch(e:any){ toast(e?.message||'Could not update lead automation.'); } };
  useEffect(()=>{ if (page==='management') void loadLeadCfg(); },[page]);
  // M32 settings center + reset/retention
  const [overview, setOverview] = useState<any>(null);
  const [resetScope, setResetScope] = useState('session');
  const [resetPrev, setResetPrev] = useState<any>(null);
  const [resetWord, setResetWord] = useState('');
  const loadOverview = async () => { try { setOverview(await api.get<any>('/v1/workspace/overview')); } catch { setOverview(null); } };
  useEffect(()=>{ if (page==='management') void loadOverview(); },[page]);
  const keepIds = () => store.threadId ? [store.threadId] : [];
  const previewReset = async (scope:string) => { setResetScope(scope); setResetWord(''); try { setResetPrev(await api.post<any>('/v1/workspace/reset/preview', { scope, keepThreadIds: keepIds() })); } catch(e:any){ toast(e?.message||'Could not preview the reset.'); } };
  const doReset = async () => { try { const r = await api.post<any>('/v1/workspace/reset', { scope: resetScope, keepThreadIds: keepIds(), confirm: resetWord }); if (resetScope !== 'session') ['helm.desktopAlerts','helm.aex.selected','helm:computeModeByThread'].forEach((k)=>localStorage.removeItem(k)); toast(`Reset done: ${r.detail}`); setTimeout(()=>window.location.reload(), 1200); } catch(e:any){ toast(e?.message||'Reset failed.'); } };
  const togglePerf = async () => { try { await api.patch<any>('/v1/workspace/maintenance', { performanceReset: !overview?.maintenance?.performanceReset }); await loadOverview(); } catch(e:any){ toast(e?.message||'Could not change it.'); } };
  // M7 sales dashboard: funnel, speed-to-lead, AI vs human, sources, team (server-computed).
  const [analytics,setAnalytics]=useState<any>(null);
  const [anDays,setAnDays]=useState(30);
  useEffect(()=>{ if (page==='reports') api.get<any>(`/v1/re/analytics?days=${anDays}`).then(setAnalytics).catch(()=>setAnalytics(null)); },[page,anDays]);
  const go = (p:PageId) => { setPage(p); setSideOpen(false); window.scrollTo({top:0,behavior:'smooth'}); };

  const newLeadsWeek = leads.filter((l:any)=> (Date.now()-new Date(l.createdAt||l.updatedAt||Date.now()).getTime()) < 7*86400000).length;
  const activeLeads = leads.filter((l:any)=>!['won','lost','closed'].includes(String(l.stage||'').toLowerCase())).length;
  const dealsInProgress = deals.filter((d:any)=>!['won','lost','closed'].includes(String(d.stage||'').toLowerCase())).length;
  const followUps = leads.filter((l:any)=>['new','contacting','contacted','qualified','nurturing'].includes(String(l.stage||'').toLowerCase())).length;
  const todayLabel = new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).toUpperCase();

  const statCards = broker ? [
    {cap:'Enterprise opportunities', value:String(activeLeads || leads.length), note:<small className="up">{'\u2191'} {newLeadsWeek} new <span style={{color:'#999'}}>this month</span></small>},
    {cap:'Managed portfolio', value:String(properties.length), note:<small>Across the agency portfolio</small>},
    {cap:'Strategic mandates', value:String(dealsInProgress || deals.length), note:<small className="up">{deals.filter((d:any)=>['negotiation','agreement','offer'].includes(String(d.stage||'').toLowerCase())).length} close to completion</small>},
    {cap:'Key meetings', value:String(events.length).padStart(2,'0'), note:<small>Executive meetings today</small>},
  ] : [
    {cap:'My active leads', value:String(activeLeads || leads.length), note:<small>Across all sources</small>},
    {cap:'New enquiries', value:String(newLeadsWeek), note:<small className="up">{'\u2191'} this week</small>},
    {cap:'Active clients', value:String(leads.filter((l:any)=>['qualified','viewing','offer','closing'].includes(String(l.stage||'').toLowerCase())).length), note:<small>Ready for matching</small>},
    {cap:'Follow-ups due', value:String(followUps).padStart(2,'0'), note:<small style={{color:'#a16f61'}}>Needs attention</small>},
  ];

  // lead CRUD
  const [leadForm,setLeadForm]=useState<any>({name:'',phone:'',email:'',interest:'',budget:'',source:'manual',stage:'new',notes:''});
  const [editingLead,setEditingLead]=useState<string|null>(null);
  const [leadFormOpen,setLeadFormOpen]=useState(false);
  const [leadSearch,setLeadSearch]=useState('');
  const [leadStage,setLeadStage]=useState('');
  const saveLead = async () => { try { if (!leadForm.name?.trim()) return toast('Lead name is required.'); const {access,...body}=leadForm; if (access==='assignee') ['name','phone','email','source'].forEach(k=>delete body[k]); if (editingLead) await api.patch(`/v1/re/leads/${editingLead}`, body); else await api.post('/v1/re/leads', body); setLeadForm({name:'',phone:'',email:'',interest:'',budget:'',source:'manual',stage:'new',notes:''}); setEditingLead(null); setLeadFormOpen(false); await loadAll(); toast(editingLead?'Lead updated.':'Lead added.'); } catch(e:any){ toast(e?.message||'Could not save lead.'); } };
  // M10: CSV import + cold outreach to the leads currently shown (consent granted only; the API enforces it too).
  const [outreachOpen,setOutreachOpen]=useState(false); const [outreachMsg,setOutreachMsg]=useState('Hi {first}, new properties matching what you were looking for just came on the market. Would you like the details?'); const [outreachRes,setOutreachRes]=useState<any>(null);
  const importCsv = async (f:File|undefined) => { if (!f) return; try { const r:any = await api.post('/v1/re/leads/import',{csv:await f.text()}); await loadAll(); toast(`Imported ${r.created} · ${r.duplicates.length} duplicates · ${r.errors.length} errors`); } catch(e:any){ toast(e?.message||'Import failed.'); } };
  const editLead = (l:any) => { setEditingLead(l.id); setLeadForm({name:l.name||'',phone:l.phone||'',email:l.email||'',interest:l.interest||'',budget:l.budget||'',source:l.source||'manual',stage:l.stage||'new',notes:l.notes||'',lostReason:l.lostReason||'',access:l.access}); setLeadFormOpen(true); go('leads'); };
  const deleteLead = async (id:string) => { try { await api.delete(`/v1/re/leads/${id}`); await loadAll(); toast('Lead removed.'); } catch(e:any){ toast(e?.message||'Could not remove lead.'); } };

  // property CRUD
  const [propForm,setPropForm]=useState<any>({title:'',area:'',priceLabel:'',priceAed:'',status:'available',kind:'villa',beds:'',baths:'',sqft:'',description:'',imageUrl:''});
  const [editingProp,setEditingProp]=useState<string|null>(null);
  const [propSearch,setPropSearch]=useState('');
  const [propStatus,setPropStatus]=useState('all');
  const saveProp = async () => { try { if (!propForm.title?.trim()) return toast('Property title is required.'); const payload = {...propForm, priceAed: propForm.priceAed?Number(propForm.priceAed):null, beds: propForm.beds?Number(propForm.beds):null, baths: propForm.baths?Number(propForm.baths):null, sqft: propForm.sqft?Number(propForm.sqft):null}; if (editingProp) await api.patch(`/v1/re/properties/${editingProp}`, payload); else await api.post('/v1/re/properties', payload); setPropForm({title:'',area:'',priceLabel:'',priceAed:'',status:'available',kind:'villa',beds:'',baths:'',sqft:'',description:'',imageUrl:''}); setEditingProp(null); await loadAll(); toast(editingProp?'Property updated.':'Property added.'); } catch(e:any){ toast(e?.message||'Could not save property.'); } };
  const editProp = (p:any) => { setEditingProp(p.id); setPropForm({title:p.title||'',area:p.area||'',priceLabel:p.priceLabel||'',priceAed:p.priceAed??'',status:p.status||'available',kind:p.kind||'villa',beds:p.beds??'',baths:p.baths??'',sqft:p.sqft??'',description:p.description||'',imageUrl:p.imageUrl||''}); go('properties'); };
  const deleteProp = async (id:string) => { try { await api.delete(`/v1/re/properties/${id}`); await loadAll(); toast('Property removed.'); } catch(e:any){ toast(e?.message||'Could not remove property.'); } };

  // deal CRUD
  const [dealForm,setDealForm]=useState<any>({title:'',clientName:'',stage:'qualified',valueAed:'',commissionAed:'',currency:'AED',notes:''});
  const [editingDeal,setEditingDeal]=useState<string|null>(null);
  const saveDeal = async () => { try { if (!dealForm.title?.trim()) return toast('Deal title is required.'); const payload = {...dealForm, valueAed: dealForm.valueAed?Number(dealForm.valueAed):0, commissionAed: dealForm.commissionAed?Number(dealForm.commissionAed):0}; if (editingDeal) await api.patch(`/v1/re/deals/${editingDeal}`, payload); else await api.post('/v1/re/deals', payload); setDealForm({title:'',clientName:'',stage:'qualified',valueAed:'',commissionAed:'',currency:'AED',notes:''}); setEditingDeal(null); await loadAll(); toast(editingDeal?'Deal updated.':'Deal added.'); } catch(e:any){ toast(e?.message||'Could not save deal.'); } };
  const editDeal = (d:any) => { setEditingDeal(d.id); setDealForm({title:d.title||'',clientName:d.clientName||'',stage:d.stage||'qualified',valueAed:d.valueAed??'',commissionAed:d.commissionAed??'',currency:d.currency||'AED',notes:d.notes||''}); go('deals'); };
  const deleteDeal = async (id:string) => { try { await api.delete(`/v1/re/deals/${id}`); await loadAll(); toast('Deal removed.'); } catch(e:any){ toast(e?.message||'Could not remove deal.'); } };

  // team CRUD
  const [teamForm,setTeamForm]=useState<any>({name:'',email:'',roleTitle:'Agent',phone:'',status:'active',notes:''});
  const [editingTeam,setEditingTeam]=useState<string|null>(null);
  const saveTeam = async () => { try { if (!teamForm.name?.trim()) return toast('Team member name is required.'); if (editingTeam) await api.patch(`/v1/re/team/${editingTeam}`, teamForm); else await api.post('/v1/re/team', teamForm); setTeamForm({name:'',email:'',roleTitle:'Agent',phone:'',status:'active',notes:''}); setEditingTeam(null); await loadAll(); toast(editingTeam?'Team member updated.':'Team member added.'); } catch(e:any){ toast(e?.message||'Could not save team member.'); } };
  const editTeam = (m:any) => { setEditingTeam(m.id); setTeamForm({name:m.name||'',email:m.email||'',roleTitle:m.roleTitle||m.role||'',phone:m.phone||'',status:m.status||'active',access:m.access||'agent',notes:m.notes||m.focus||''}); go('team'); };
  const deleteTeam = async (id:string) => { try { await api.delete(`/v1/re/team/${id}`); await loadAll(); toast('Team member removed.'); } catch(e:any){ toast(e?.message||'Could not remove team member.'); } };

  // calendar create
  const [eventForm,setEventForm]=useState<any>({title:'',startTime:'',endTime:'',location:'',description:''});
  const saveEvent = async () => { try { if (!eventForm.title?.trim() || !eventForm.startTime) return toast('Event title and start time are required.'); const start = new Date(eventForm.startTime).toISOString(); const end = eventForm.endTime ? new Date(eventForm.endTime).toISOString() : new Date(new Date(eventForm.startTime).getTime()+60*60*1000).toISOString(); await api.post('/v1/calendar/events', {title:eventForm.title,startTime:start,endTime:end,location:eventForm.location,description:eventForm.description}); setEventForm({title:'',startTime:'',endTime:'',location:'',description:''}); await loadAll(); toast('Calendar event created.'); } catch(e:any){ toast(e?.message||'Could not create event.'); } };

  const upcoming = [...events].filter((e:any)=>new Date(e.start||e.startTime||e.startsAt||0).getTime() >= Date.now()-3600_000).sort((a:any,b:any)=>new Date(a.start||a.startTime||a.startsAt||0).getTime()-new Date(b.start||b.startTime||b.startsAt||0).getTime()).slice(0,5);
  const recentLeads = [...leads].sort((a:any,b:any)=>new Date(b.updatedAt||b.createdAt||0).getTime()-new Date(a.updatedAt||a.createdAt||0).getTime()).slice(0,8);
  const recentActivity = [...activity].slice(0,6);

  const heroImg = "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85";
  const villas = [
    'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=900&q=80',
  ];

  return (
    <div className="re21">
      <div className="app">
        <header className="top">
          <div style={{display:'flex',alignItems:'center'}}>
            <button className="mobilemenu" onClick={()=>setSideOpen(v=>!v)}>☰</button>
            <div className="brand">HelmUI<small>{broker ? 'BROKERAGE · STRATEGIC OPERATIONS' : 'AGENT · STRATEGIC OPERATIONS'}</small></div>
          </div>
          <div className="topright">
            <span className="hide-mobile" style={{fontSize:10,color:'#888'}}>{broker ? 'Principal workspace' : 'Agent workspace'}</span>
            <button className="btn light hide-mobile" onClick={()=>{ setChatOpen(false); setTourStep(0); }} title="Step-by-step guide to the workspace">Guide</button>
            <button className="ai-topbtn" onClick={()=>setChatOpen(v=>!v)} title="Chat with AI assistant" aria-label="Open AI assistant chat" aria-expanded={chatOpen}>
              <span className="ai-topbtn-ico">✦</span>
              <span className="ai-topbtn-copy hide-mobile"><b>AI assistant</b><small>{broker ? 'Briefings & decisions' : 'Follow-ups & next steps'}</small></span>
            </button>
            <div className="usermenu-wrap notif-wrap hide-mobile">
              <button className="btn light" onClick={()=>setNotifOpen(v=>!v)} aria-haspopup="menu" aria-expanded={notifOpen}>Notifications{unread.length ? ` (${unread.length})` : ''}</button>
              {notifOpen && <div className="usermenu" role="menu" style={{width:300}}>
                <div className="usermenu-meta"><b>{unread.length ? `${unread.length} unread` : 'All caught up'}</b><small>Escalations, SLA breaches, stuck deals and approvals.</small></div>
                <div style={{maxHeight:300,overflowY:'auto'}}>
                  {notifs.slice(0, 8).map((n:any)=>(<button key={n.id} role="menuitem" className="usermenu-item" style={{opacity:n.read?.6:1}} onClick={()=>readNotif(n.id)}><b style={{display:'block',fontSize:11}}>{n.title}</b><small style={{display:'block',fontSize:9,color:'#8a808d',marginTop:3,whiteSpace:'normal'}}>{n.body}</small></button>))}
                  {!notifs.length && <div className="usermenu-item">No notifications yet.</div>}
                </div>
                {unread.length > 0 && <button role="menuitem" className="usermenu-item" onClick={()=>readNotif()}>Mark all as read</button>}
                <button role="menuitemcheckbox" aria-checked={desktopAlerts} className="usermenu-item" onClick={toggleDesktopAlerts}>Desktop alerts (Windows/macOS): <b>{desktopAlerts ? 'on' : 'off'}</b></button>
              </div>}
            </div>
            <div className="usermenu-wrap">
              <button className="avatar" onClick={()=>setUserMenuOpen(v=>!v)} title={name} style={{border:0}} aria-haspopup="menu" aria-expanded={userMenuOpen}>{initials}</button>
              {userMenuOpen && <div className="usermenu" role="menu">
                <div className="usermenu-meta"><b>{name}</b><small>{store.workspace?.user?.email || ''}</small></div>
                <button className="usermenu-item" onClick={()=>{ setUserMenuOpen(false); go('identity'); }}>Identity</button>
                <button className="usermenu-item danger" onClick={async()=>{ setUserMenuOpen(false); await store.signOut(); }}>Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        <div className="layout">
          <aside className={'side'+(sideOpen?' open':'')}>
            <p className="workspace-label">MY WORKSPACE</p>
            <nav className="nav" id="nav">
              {nav.map((item) => (
                <button key={item.id} className={page===item.id?'active':''} data-page={item.id} onClick={()=>go(item.id)}>
                  <span className="ico">{item.icon}</span> {item.label}
                </button>
              ))}
            </nav>

          </aside>
          <main className="main">

            {page === 'overview' && <section id="overview" className="page">
              <div className="pagehead"><div><div className="eyebrow">{todayLabel} · YOUR BUSINESS AT A GLANCE</div><h1 className="heading">The bigger picture.<br />And what moves it.</h1><p className="sub">Good morning, {name.split(/\s+/)[0] || (broker?'Alex':'Alex')}. {broker ? 'Your focus today: major relationships, high-value mandates and the deals shaping the business.' : 'Your focus today: follow up with active leads, keep viewings moving, and close the next deal.'}</p></div><div className="actions"><button className="btn light" onClick={()=>go('reports')}>↓ Export report</button><button className="btn" onClick={()=>go('leads')}>＋ Add a lead</button></div></div>
              <div className="grid stats">{statCards.map((s)=> <div className="stat" key={s.cap}><span className="cap">{s.cap}</span><strong>{s.value}</strong>{s.note}</div>)}</div>
              {broker && <Suspense fallback={null}><GodsEyeMap /></Suspense>}
              <div className="hero"><div className="hero-img" style={{backgroundImage:`url('${heroImg}')`}}></div><div className="hero-copy"><div className="eyebrow" style={{color:'#cbb4d2'}}>{broker ? "A PRINCIPAL\u2019S VIEW OF THE BUSINESS" : 'YOUR PORTFOLIO, AT A GLANCE'}</div><h2>{broker ? <>Build the right<br />relationships.<br />Move the market.</> : <>Match the right<br />client to the<br />right home.</>}</h2><p>{broker ? 'A high-level view of the portfolio, institutional relationships and major transactions — with day-to-day agent operations delegated to your team.' : 'Keep your listings, leads and viewings connected so every client gets a thoughtful, timely experience.'}</p><button className="btn lav" onClick={()=>go('properties')}>View portfolio ↗</button></div></div>
              <div className="grid two">
                <div className="panel"><div className="panel-top"><h2 className="panel-title">Business momentum</h2><button className="textlink" onClick={()=>go('reports')}>View reports ↗</button></div><div className="chart">{[48,72,58,86,65,100,78,91].map((h,i)=><i key={i} style={{height:`${h}%`}} />)}</div><div className="chartlabels"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div>
                <div className="panel"><div className="panel-top"><h2 className="panel-title">{broker ? 'Principal briefing' : 'Today\u2019s briefing'}</h2><span className="pill purple">INSIGHT</span></div><p style={{font:'21px/1.35 var(--serif)',margin:'10px 0'}}>“{broker ? 'Your highest-value work is where your relationships, reputation and capital meet.' : 'The fastest wins come from quick follow-up and clear next steps for every active lead.'}”</p><p style={{fontSize:10,color:'#888',lineHeight:1.7}}>{dealsInProgress} active deal{dealsInProgress===1?'':'s'} and {followUps} lead{followUps===1?'':'s'} need follow-up. {broker ? 'Routine client follow-ups remain with the assigned teams.' : 'Focus on the warmest clients first.'}</p><button className="textlink" onClick={()=>go('workflows')}>Open executive priorities ↗</button></div>
              </div>
              <div className="grid two" style={{marginTop:18}}>
                <div className="panel"><div className="panel-top"><h2 className="panel-title">{broker ? 'Relationships requiring your attention' : 'Leads requiring your attention'}</h2><button className="textlink" onClick={()=>go('leads')}>{broker ? 'All relationships' : 'All leads'} ↗</button></div>
                  {recentLeads.slice(0,3).map((l:any,idx:number)=>(<div className="row" key={l.id||idx}><div className="person"><div className="personpic" style={idx===1?{background:'#d9e5dc'}:idx===2?{background:'#eadfc8'}:undefined}>{String(l.name||'L').split(/\s+/).slice(0,2).map((s:string)=>s[0]).join('').toUpperCase()}</div><div><b>{l.name||'Unnamed lead'}</b><small>{l.interest||l.source||'Lead'}{l.budget?` · ${l.budget}`:''}</small></div></div><span className={"pill "+(idx===0?'peach':idx===1?'purple':'')}>{String(l.stage||'New')}</span></div>))}
                  {!recentLeads.length && <div className="row"><div><b style={{fontSize:11}}>No leads yet</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Add your first lead to see real relationship activity here.</small></div></div>}
                </div>
                <div className="panel"><div className="panel-top"><h2 className="panel-title">Executive calendar</h2><button className="textlink" onClick={()=>go('calendar')}>View calendar ↗</button></div>
                  {upcoming.slice(0,3).map((e:any)=>(<div className="row" key={e.id}><div><b style={{fontSize:11}}>{e.title||'Event'}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{fmtDate(e.start||e.startTime||e.startsAt||e.date)}{e.location?` · ${e.location}`:''}</small></div><b className="amount">{fmtTime(e.start||e.startTime||e.startsAt||e.date)}</b></div>))}
                  {!upcoming.length && <div className="row"><div><b style={{fontSize:11}}>No calendar events loaded</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Connect Google Calendar in Apps / Connectors or create an event in Calendar.</small></div></div>}
                </div>
              </div>
              <div className="panel" style={{marginTop:18}}><div className="panel-top"><h2 className="panel-title">{broker ? "Principal\u2019s decision desk" : "My next actions"}</h2><span className="pill peach">{Math.max(deals.slice(0,3).length, 0)} decisions</span></div>
                {deals.slice(0,3).map((d:any)=>(<div className="row" key={d.id}><div><b style={{fontSize:11}}>{d.title||'Deal'}{d.clientName?` · ${d.clientName}`:''}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{String(d.stage||'open')}{d.valueAed?` · ${money(d.valueAed)}`:''}</small></div><button className="btn light" onClick={()=>go('deals')}>Review brief</button></div>))}
                {!deals.length && <div className="row"><div><b style={{fontSize:11}}>No deal decisions yet</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Add deals to see real pipeline decisions here.</small></div></div>}
                <p style={{fontSize:9,color:'#999',margin:'13px 0 0'}}>{broker ? 'Operational follow-ups, viewings and routine agent activity remain delegated to the responsible teams.' : 'Keep momentum by closing the next follow-up before end of day.'}</p>
              </div>
              <div className="feature-strip"><div className="feature"><div className="eyebrow">01 · BUILD THE RIGHT NETWORK</div><h3>Relationships<br/>open doors.</h3><p>Stay close to the decision-makers, owners and institutions behind major opportunities.</p></div><div className="feature"><div className="eyebrow">02 · SEE THE WHOLE PORTFOLIO</div><h3>The right mandate<br/>changes the business.</h3><p>Understand portfolio value, strategic fit and opportunity across the agency.</p></div><div className="feature"><div className="eyebrow">03 · LEAD AT THE RIGHT LEVEL</div><h3>Delegate the detail.<br/>Own the direction.</h3><p>Keep your time on major negotiations, partnerships and decisions that need the principal.</p></div></div>
            </section>}

            {page === 'leads' && <section id="leads" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'INSTITUTIONS, INVESTORS & KEY ACCOUNTS':'YOUR CLIENT RELATIONSHIPS'}</div><h1 className="heading">{broker?<>The relationships<br />behind the deals.</>:<>Every client<br />starts somewhere.</>}</h1><p className="sub">{broker?'Manage strategic accounts, institutional clients, developers, landowners and the decision-makers behind high-value mandates.':'Keep every enquiry, buyer, seller and active client organised. Know what they need, when to follow up and what will move them closer to a decision.'}</p></div><div className="actions"><label className="btn light" style={{cursor:'pointer'}}>Import CSV<input type="file" accept=".csv,text/csv" aria-label="Import leads CSV" style={{display:'none'}} onChange={e=>{ importCsv(e.target.files?.[0]); e.target.value=''; }} /></label><a className="btn light" href="/v1/re/leads/export.csv" download>Export CSV</a><button className="btn light" onClick={()=>{ setOutreachRes(null); setOutreachOpen(!outreachOpen); }}>Outreach</button><button className="btn" onClick={()=>{ setEditingLead(null); setLeadForm({name:'',phone:'',email:'',interest:'',budget:'',source:'manual',stage:'new',notes:''}); setLeadFormOpen(true); setTimeout(()=>document.getElementById('lead-name')?.focus(), 80); }}>＋ Add client</button></div></div>
              <div className="grid stats">
                <div className="stat"><span className="cap">{broker?'Key accounts':'My active leads'}</span><strong>{leads.length}</strong><small>Across all sources</small></div>
                <div className="stat"><span className="cap">{broker?'New mandates':'New enquiries'}</span><strong>{newLeadsWeek}</strong><small className="up">↑ {newLeadsWeek} this week</small></div>
                <div className="stat"><span className="cap">{broker?'Active accounts':'Active clients'}</span><strong>{activeLeads}</strong><small>Ready for matching</small></div>
                <div className="stat"><span className="cap">{broker?'Principal attention':'Follow-ups due'}</span><strong>{String(followUps).padStart(2,'0')}</strong><small style={{color:'#a16f61'}}>Needs attention</small></div>
              </div>

              <div className="panel">
                <div className="panel-top"><h2 className="panel-title">{broker?'Strategic relationship book':'My lead & client book'}</h2><input className="search" placeholder="Search organisations or contacts…" value={leadSearch} onChange={e=>setLeadSearch(e.target.value)} /></div>
                <div className="filters">
                  {(broker
                    ? [{k:'',label:'Key accounts'},{k:'new',label:'New'},{k:'qualified',label:'Qualified'},{k:'offer',label:'Offer'}]
                    : [{k:'',label:'My active leads'},{k:'new',label:'New'},{k:'qualified',label:'Qualified'},{k:'offer',label:'Offer'}]
                  ).map((f)=> {
                    const active = leadStage===f.k;
                    return <button key={f.label} className="btn light" style={active?{background:'#efe7ef',borderColor:'#cdb8cf'}:undefined} onClick={()=>setLeadStage(f.k)}>{f.label}</button>;
                  })}
                </div>

                {(leadFormOpen || editingLead) && <div id="lead-editor-panel" style={{margin:'0 0 18px',padding:'16px',border:'1px solid var(--line)',background:'#fbf8fa'}}>
                  <div className="panel-top" style={{marginBottom:12}}><h2 className="panel-title" style={{fontSize:22}}>{editingLead?'Edit lead':'Add a lead'}</h2><button className="textlink" onClick={()=>{setEditingLead(null); setLeadFormOpen(false); setLeadForm({name:'',phone:'',email:'',interest:'',budget:'',source:'manual',stage:'new',notes:''});}}>Close</button></div>
                  <div style={{display:'grid',gap:10}}>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
                      <input id="lead-name" className="search" style={{width:'100%'}} placeholder="Name *" value={leadForm.name} onChange={e=>setLeadForm({...leadForm,name:e.target.value})} />
                      <input className="search" style={{width:'100%'}} placeholder="Phone" value={leadForm.phone} onChange={e=>setLeadForm({...leadForm,phone:e.target.value})} />
                      <input className="search" style={{width:'100%'}} placeholder="Email" value={leadForm.email} onChange={e=>setLeadForm({...leadForm,email:e.target.value})} />
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
                      <input className="search" style={{width:'100%'}} placeholder={broker?'Strategic requirement':'Interest / requirement'} value={leadForm.interest} onChange={e=>setLeadForm({...leadForm,interest:e.target.value})} />
                      <input className="search" style={{width:'100%'}} placeholder={broker?'Indicative value / budget':'Budget'} value={leadForm.budget} onChange={e=>setLeadForm({...leadForm,budget:e.target.value})} />
                      <select className="search" style={{width:'100%'}} value={leadForm.stage} onChange={e=>setLeadForm({...leadForm,stage:e.target.value})}>{['new','contacting','contacted','qualified','nurturing','viewing','offer','closing','won','lost','dormant'].map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select>
                      {leadForm.stage==='lost' && <input className="search" style={{width:'100%'}} placeholder="Lost reason *" aria-label="Lost reason" value={leadForm.lostReason||''} onChange={e=>setLeadForm({...leadForm,lostReason:e.target.value})} />}
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 2fr',gap:10}}>
                      <input className="search" style={{width:'100%'}} placeholder="Source" value={leadForm.source} onChange={e=>setLeadForm({...leadForm,source:e.target.value})} />
                      <input className="search" style={{width:'100%'}} placeholder="Notes" value={leadForm.notes} onChange={e=>setLeadForm({...leadForm,notes:e.target.value})} />
                    </div>
                    <div className="actions"><button className="btn" onClick={saveLead}>{editingLead?'Save changes':'Add lead'}</button></div>
                  </div>
                </div>}

                {outreachOpen && (()=>{ const shown=leads.filter((l:any)=>{ const q=leadSearch.toLowerCase(); const hay=`${l.name||''} ${l.phone||''} ${l.email||''} ${l.interest||''} ${l.notes||''}`.toLowerCase(); return (!q||hay.includes(q)) && (!leadStage||String(l.stage||'').toLowerCase()===leadStage); }); const ok=shown.filter((l:any)=>l.consent==='granted'); return (
                  <div className="panel" id="outreach-panel" style={{marginBottom:14}}><div className="panel-top"><h2 className="panel-title" style={{fontSize:20}}>Outreach</h2><small>{ok.length} of {shown.length} shown leads have consent</small></div>
                    <textarea className="search" aria-label="Outreach message" style={{width:'100%',minHeight:70}} value={outreachMsg} onChange={e=>setOutreachMsg(e.target.value)} />
                    <div className="row"><small style={{color:'#777'}}>{'{first}'} = first name. Leads contacted in the last 30 days are skipped; sent leads join the follow-up cadence.</small>
                      <button className="btn" disabled={!ok.length||outreachMsg.trim().length<10} onClick={async()=>{ try { const r:any=await api.post('/v1/re/leads/outreach',{leadIds:ok.slice(0,200).map((l:any)=>l.id),message:outreachMsg}); setOutreachRes(r); await loadAll(); } catch(e:any){ toast(e?.message||'Outreach failed.'); } }}>Send to {Math.min(ok.length,200)} leads</button></div>
                    {outreachRes && <div id="outreach-result"><b style={{fontSize:11}}>{outreachRes.sent} sent · {outreachRes.skipped} skipped · {outreachRes.blocked} blocked · {outreachRes.targeted-outreachRes.sent-outreachRes.skipped-outreachRes.blocked} not delivered</b>{outreachRes.results.slice(0,8).map((x:any)=><div className="row" key={x.leadId}><span style={{fontSize:11}}>{x.name}</span><span className="pill">{x.outcome}{x.detail?` · ${x.detail}`:''}</span></div>)}</div>}
                  </div>); })()}
                <div className="table-wrap"><table className="table" id="leadTable"><thead><tr><th>{broker?'Organisation / contact':'Client / lead'}</th><th>{broker?'Strategic requirement':'Requirement'}</th><th>{broker?'Indicative value':'Budget / value'}</th><th>{broker?'Relationship':'Lead status'}</th><th>{broker?'Principal action':'Next action'}</th></tr></thead><tbody>
                  {leads.filter((l:any)=>{ const q=leadSearch.toLowerCase(); const hay=`${l.name||''} ${l.phone||''} ${l.email||''} ${l.interest||''} ${l.notes||''}`.toLowerCase(); return (!q||hay.includes(q)) && (!leadStage||String(l.stage||'').toLowerCase()===leadStage); }).map((l:any)=>(
                    <tr key={l.id}>
                      <td><b>{l.name||'Unnamed'}</b><br/><small>{l.email||l.phone||l.source||'-'}</small>{(l.qualification?.enrichment?.phoneCountry||l.qualification?.enrichment?.company) && <small style={{display:'block',color:'#999'}}>{[l.qualification.enrichment.company,l.qualification.enrichment.phoneCountry].filter(Boolean).join(' · ')}{l.qualification.enrichment.possibleDuplicateOf?' · possible duplicate':''}</small>}</td>
                      <td>{l.interest||'-'}</td>
                      <td>{l.budget||'-'}</td>
                      <td><span className={"pill "+(String(l.stage)==='new'?'peach':String(l.stage)==='qualified'?'purple':'')}>{String(l.stage||'new')}</span></td>
                      <td style={{whiteSpace:'nowrap'}}>
                        {l.nextAction && <small style={{display:'block',maxWidth:260,whiteSpace:'normal',color:'#666',marginBottom:4}}>{l.nextAction}</small>}
                        {l.cadence?.aiPaused && <span className="pill peach" style={{marginRight:6}}>Human</span>}
                        <button className="textlink" onClick={()=>editLead(l)}>Edit</button>{' '}
                        <button className="textlink" onClick={async()=>{ try { await api.post(`/v1/re/leads/${l.id}/takeover`,{aiPaused:!l.cadence?.aiPaused}); await loadAll(); toast(l.cadence?.aiPaused?'Handed back to AI.':'You took over: AI stopped messaging this lead.'); } catch(e:any){ toast(e?.message||'Could not change.'); } }}>{l.cadence?.aiPaused?'Hand back to AI':'Take over'}</button>{' '}
                        <button className="textlink" style={{color:'#a16f61'}} onClick={()=>deleteLead(l.id)}>Remove</button>
                      </td>
                    </tr>
                  ))}
                  {!leads.length && <tr><td colSpan={5} style={{color:'#888',padding:18}}>No leads yet.</td></tr>}
                </tbody></table></div>
              </div>
            </section>}

            {page === 'properties' && <section id="properties" className="page">
              <div className="pagehead"><div><div className="eyebrow">A COLLECTION OF PLACES TO CALL HOME</div><h1 className="heading">{broker?<>The property edit.</>:<>Find the right place.</>}</h1><p className="sub">{broker?'Thoughtfully presented spaces, with the details that help the right decision take shape.':'Browse available properties, understand client preferences and build thoughtful shortlists that match each buyer or seller requirement.'}</p></div><div className="actions"><button className="btn" onClick={()=>{ setEditingProp(null); setPropForm({title:'',area:'',priceLabel:'',priceAed:'',status:'available',kind:'villa',beds:'',baths:'',sqft:'',description:'',imageUrl:''}); document.getElementById('prop-editor')?.scrollIntoView({behavior:'smooth',block:'center'}); }}>＋ Add property</button></div></div>
              <div className="filters"><input className="search" placeholder="Search properties…" value={propSearch} onChange={e=>setPropSearch(e.target.value)} /><select className="search" value={propStatus} onChange={e=>setPropStatus(e.target.value)}><option value="all">Any status</option><option value="available">Available</option><option value="listed">Listed</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="rented">Rented</option><option value="off_market">Off market</option></select><span className="pill">{properties.length} total</span></div>
              <div className="grid property-grid" id="propertiesGrid">
                {properties.filter((p:any)=>{ const q=propSearch.toLowerCase(); const hay=`${p.title||''} ${p.area||''}`.toLowerCase(); return (!q||hay.includes(q)) && (propStatus==='all'||String(p.status||'')===propStatus); }).map((p:any,idx:number)=>(
                  <article className="property" key={p.id}>
                    <img src={p.imageUrl || villas[idx%villas.length]} alt={p.title||'Property'} />
                    <div className="property-body">
                      <span className={"pill "+(String(p.status)==='available'?'':String(p.status)==='reserved'?'purple':String(p.status)==='sold'?'peach':'')}>{String(p.status||'available').toUpperCase()}</span>
                      <h3>{p.title}</h3>
                      <div className="meta">{[p.area, p.beds?`${p.beds} bed`:null, p.baths?`${p.baths} bath`:null, p.sqft?`${Number(p.sqft).toLocaleString()} sq ft`:null].filter(Boolean).join(' · ')||'No details yet'}</div>
                      <div className="price">{p.priceLabel || (p.priceAed?money(p.priceAed):'-')} <span style={{color:'#999',fontSize:10}}>{p.ref?` · Ref. ${p.ref}`:''}</span></div>
                      <div style={{display:'flex',gap:10,marginTop:12}}>
                        <button className="textlink" onClick={()=>editProp(p)}>Edit</button>
                        <button className="textlink" style={{color:'#a16f61'}} onClick={()=>deleteProp(p.id)}>Remove</button>
                      </div>
                    </div>
                  </article>
                ))}
                {!properties.length && ([
                  {status:'AVAILABLE', title:'Northstar portfolio', meta:'Westlake · 4 bed · 3 bath · 2,450 sq ft', price:'$825,000', ref:'Ref. 21O-104', img:'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=85', cls:''},
                  {status:'FEATURED', title:'Meridian housing programme', meta:'Old Town · 3 bed · 2 bath · 1,920 sq ft', price:'$640,000', ref:'Ref. 21O-108', img:'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=80', cls:'purple'},
                  {status:'UNDER OFFER', title:'Riverside mixed-use', meta:'North Ridge · 5 bed · 4 bath · 3,100 sq ft', price:'$1,150,000', ref:'Ref. 21O-112', img:'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=900&q=80', cls:'peach'},
                  {status:'AVAILABLE', title:'Northstar phase two', meta:'Parkside · 2 bed · 2 bath · 1,480 sq ft', price:'$510,000', ref:'', img:'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=900&q=80', cls:''},
                  {status:'AVAILABLE', title:'The Lightwell', meta:'Westlake · 3 bed · 2 bath · 2,020 sq ft', price:'$735,000', ref:'', img:'https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=900&q=80', cls:''},
                  {status:'NEW LISTING', title:'Crestline joint venture', meta:'South Quarter · 4 bed · 3 bath · 2,680 sq ft', price:'$890,000', ref:'', img:'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=80', cls:'purple'},
                ].filter((p:any)=>{ const q=propSearch.toLowerCase(); const hay=`${p.title} ${p.meta}`.toLowerCase(); return (!q||hay.includes(q)) && (propStatus==='all' || (propStatus==='available' && p.status.includes('AVAILABLE')) || (propStatus==='reserved' && p.status.includes('OFFER')) || (propStatus==='listed' && p.status.includes('LISTING'))); }).map((p:any,idx:number)=>(
                  <article className="property" key={`sample-${idx}`}>
                    <img src={p.img} alt={p.title} />
                    <div className="property-body">
                      <span className={"pill "+p.cls}>{p.status}</span>
                      <h3>{p.title}</h3>
                      <div className="meta">{p.meta}</div>
                      <div className="price">{p.price} <span style={{color:'#999',fontSize:10}}>{p.ref?` · ${p.ref}`:''}</span></div>
                    </div>
                  </article>
                ))) }
              </div>
              {!properties.length && <p style={{fontSize:10,color:'#888',marginTop:10}}>Sample layout shown for visual reference. Add a property to save and manage real listings.</p>}
              <div className="panel" id="prop-editor" style={{marginTop:18}}>
                <div className="panel-top"><h2 className="panel-title">{editingProp?'Edit property':'Add a property'}</h2>{editingProp && <button className="textlink" onClick={()=>{setEditingProp(null); setPropForm({title:'',area:'',priceLabel:'',priceAed:'',status:'available',kind:'villa',beds:'',baths:'',sqft:'',description:'',imageUrl:''});}}>Cancel edit</button>}</div>
                <div style={{display:'grid',gap:10}}>
                  <input id="prop-title" className="search" style={{width:'100%'}} placeholder="Title *" value={propForm.title} onChange={e=>setPropForm({...propForm,title:e.target.value})} />
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Area / community" value={propForm.area} onChange={e=>setPropForm({...propForm,area:e.target.value})} />
                    <input className="search" style={{width:'100%'}} placeholder="Price label (e.g. AED 15M)" value={propForm.priceLabel} onChange={e=>setPropForm({...propForm,priceLabel:e.target.value})} />
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Price (AED number)" value={propForm.priceAed} onChange={e=>setPropForm({...propForm,priceAed:e.target.value})} />
                    <select className="search" style={{width:'100%'}} value={propForm.status} onChange={e=>setPropForm({...propForm,status:e.target.value})}><option value="available">Available</option><option value="listed">Listed</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="rented">Rented</option><option value="off_market">Off market</option></select>
                    <select className="search" style={{width:'100%'}} value={propForm.kind} onChange={e=>setPropForm({...propForm,kind:e.target.value})}><option value="villa">Villa</option><option value="apartment">Apartment</option><option value="penthouse">Penthouse</option><option value="townhouse">Townhouse</option><option value="plot">Plot</option><option value="commercial">Commercial</option></select>
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Beds" value={propForm.beds} onChange={e=>setPropForm({...propForm,beds:e.target.value})} />
                    <input className="search" style={{width:'100%'}} placeholder="Baths" value={propForm.baths} onChange={e=>setPropForm({...propForm,baths:e.target.value})} />
                    <input className="search" style={{width:'100%'}} placeholder="Sqft" value={propForm.sqft} onChange={e=>setPropForm({...propForm,sqft:e.target.value})} />
                  </div>
                  <input className="search" style={{width:'100%'}} placeholder="Image URL (optional)" value={propForm.imageUrl} onChange={e=>setPropForm({...propForm,imageUrl:e.target.value})} />
                  <textarea className="search" style={{width:'100%',minHeight:70}} placeholder="Description / notes" value={propForm.description} onChange={e=>setPropForm({...propForm,description:e.target.value})} />
                  <div className="actions"><button className="btn" onClick={saveProp}>{editingProp?'Save changes':'Add property'}</button></div>
                </div>
              </div>
            </section>}

            {page === 'deals' && <section id="deals" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'HIGH-VALUE MANDATES, FROM STRATEGY TO CLOSE':'MY DEALS'}</div><h1 className="heading">{broker?<>Good matches.<br />Great outcomes.</>:<>Where relationships<br />become revenue.</>}</h1><p className="sub">{broker?'Track strategic mandates and high-value deals shaping the business.':'Track your active deals from first enquiry and property visit through offer, negotiation, agreement and closing.'}</p></div><div className="actions"><button className="btn" onClick={()=>{ setEditingDeal(null); setDealForm({title:'',clientName:'',stage:'qualified',valueAed:'',commissionAed:'',currency:'AED',notes:''}); document.getElementById('deal-editor')?.scrollIntoView({behavior:'smooth'}); }}>＋ Create deal</button></div></div>
              <div className="grid stats">
                <div className="stat"><span className="cap">{broker?'Strategic pipeline':'My sales pipeline'}</span><strong>{money(deals.reduce((s:number,d:any)=>s+Number(d.valueAed||0),0))}</strong><small>{deals.length} deals</small></div>
                <div className="stat"><span className="cap">At negotiation</span><strong>{String(deals.filter((d:any)=>['negotiation','offer'].includes(String(d.stage||'').toLowerCase())).length).padStart(2,'0')}</strong><small>Commercial terms in play</small></div>
                <div className="stat"><span className="cap">Under agreement</span><strong>{String(deals.filter((d:any)=>['agreement','won','closed'].includes(String(d.stage||'').toLowerCase())).length).padStart(2,'0')}</strong><small>Closing / due diligence</small></div>
                <div className="stat"><span className="cap">Potential commission</span><strong>{money(deals.reduce((s:number,d:any)=>s+Number(d.commissionAed||0),0))}</strong><small className="up">Recorded</small></div>
              </div>
              <div className="kanban">
                {[
                  {key:'qualified', label:'Qualified mandate'},
                  {key:'proposal', label:'Proposal & diligence', stages:['viewing','proposal','offer']},
                  {key:'negotiation', label:'Negotiation', stages:['negotiation']},
                  {key:'agreement', label:'Agreement & closing', stages:['agreement','won','closed','lost']},
                ].map((lane:any)=>{
                  const laneDeals = deals.filter((d:any)=> (lane.stages||[lane.key]).includes(String(d.stage||'').toLowerCase()));
                  return <div className="lane" key={lane.key}><div className="lanehead"><b>{lane.label}</b><span className="pill">{laneDeals.length}</span></div>
                    {laneDeals.map((d:any)=>(<div className="deal" key={d.id}><b>{d.title}</b><p style={{margin:'0 0 6px',fontSize:10,color:'#777'}}>{d.clientName||'No client'} {d.valueAed?`· ${money(d.valueAed)}`:''}</p><span className="pill">{String(d.stage||'open')}</span><div style={{display:'flex',gap:8,marginTop:8}}><button className="textlink" onClick={()=>editDeal(d)}>Edit</button><button className="textlink" style={{color:'#a16f61'}} onClick={()=>deleteDeal(d.id)}>Remove</button></div></div>))}
                    {!laneDeals.length && <div className="deal"><small>No deals in this stage.</small></div>}
                  </div>;
                })}
              </div>
              <div className="panel" id="deal-editor" style={{marginTop:18}}>
                <div className="panel-top"><h2 className="panel-title">{editingDeal?'Edit deal':'Create deal'}</h2>{editingDeal && <button className="textlink" onClick={()=>{setEditingDeal(null); setDealForm({title:'',clientName:'',stage:'qualified',valueAed:'',commissionAed:'',currency:'AED',notes:''});}}>Cancel edit</button>}</div>
                <div style={{display:'grid',gap:10}}>
                  <input className="search" style={{width:'100%'}} placeholder="Deal title *" value={dealForm.title} onChange={e=>setDealForm({...dealForm,title:e.target.value})} />
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Client name" value={dealForm.clientName} onChange={e=>setDealForm({...dealForm,clientName:e.target.value})} />
                    <select className="search" style={{width:'100%'}} value={dealForm.stage} onChange={e=>setDealForm({...dealForm,stage:e.target.value})}><option value="qualified">Qualified</option><option value="viewing">Viewing</option><option value="offer">Offer</option><option value="negotiation">Negotiation</option><option value="agreement">Agreement</option><option value="won">Won</option><option value="lost">Lost</option></select>
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Value (AED)" value={dealForm.valueAed} onChange={e=>setDealForm({...dealForm,valueAed:e.target.value})} />
                    <input className="search" style={{width:'100%'}} placeholder="Commission (AED)" value={dealForm.commissionAed} onChange={e=>setDealForm({...dealForm,commissionAed:e.target.value})} />
                  </div>
                  <textarea className="search" style={{width:'100%',minHeight:70}} placeholder="Notes" value={dealForm.notes} onChange={e=>setDealForm({...dealForm,notes:e.target.value})} />
                  <div className="actions"><button className="btn" onClick={saveDeal}>{editingDeal?'Save changes':'Create deal'}</button></div>
                </div>
              </div>
            </section>}

            {page === 'marketing' && <section id="marketing" className="page">
              <div className="pagehead"><div><div className="eyebrow">MAKE EVERY LISTING FEEL LIKE AN INVITATION</div><h1 className="heading">Stories worth<br />sharing.</h1><p className="sub">A considered marketing studio for listings, campaigns and conversations.</p></div><button className="btn" onClick={()=>go('properties')}>＋ New campaign</button></div>
              <div className="grid two">
                <div className="panel">
                  <div className="eyebrow">FEATURED LISTING CAMPAIGN</div>
                  <h2 className="panel-title" style={{fontSize:30, margin:'10px 0 12px'}}>A little more room<br />for living.</h2>
                  <img style={{width:'100%',height:220,objectFit:'cover',display:'block',marginBottom:12}} src={(properties[0]?.imageUrl) || 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1000&q=80'} alt="" />
                  <p style={{font:'18px/1.5 var(--serif)', margin:'0 0 12px'}}>{properties[0]?.title || 'Meridian housing programme'} · {properties[0]?.area ? properties[0].area : 'A home with room to grow.'}</p>
                  <button className="btn lav" onClick={()=>{ const p = properties[0]; if(p){ const text = `${p.title}${p.area?` - ${p.area}`:''}${p.priceLabel?` (${p.priceLabel})`:''}`; Promise.resolve(navigator.clipboard?.writeText(text)).then(()=>toast(navigator.clipboard ? 'Campaign summary copied.' : `Campaign: ${text}`), ()=>toast(`Copying is blocked by this browser. Campaign: ${text}`)); } else { toast('Add a property to preview a real campaign.'); go('properties'); } }}>Preview campaign ↗</button>
                </div>
                <div className="panel">
                  <h2 className="panel-title">Campaign at a glance</h2>
                  <div className="row"><span>Active listings</span><b>{properties.length}</b></div>
                  <div className="row"><span>Lead enquiries</span><b>{leads.length}</b></div>
                  <div className="row"><span>Deals in progress</span><b>{dealsInProgress}</b></div>
                  <div className="row"><span>Saved workflows</span><b>{String(workflows.length).padStart(2,'0')}</b></div>
                  <div style={{background:'#f1e5f4',padding:18,marginTop:18}}>
                    <div className="eyebrow">AI CONTENT STUDIO</div>
                    <h3 style={{font:'23px/1.2 var(--serif)',margin:'0 0 7px'}}>The words are almost there.</h3>
                    <p style={{fontSize:10,color:'#756b75',lineHeight:1.7,margin:'0 0 10px'}}>Create a property description, social caption or client email draft. Review everything before publishing.</p>
                    <button className="textlink" onClick={()=>go('aiworkspace')}>Create something ↗</button>
                  </div>
                </div>
              </div>
              <div className="feature-strip">
                <div className="feature"><h3>Listing<br />descriptions</h3><p>Bring each property to life with thoughtful, distinctive copy.</p></div>
                <div className="feature"><h3>Social<br />storytelling</h3><p>Prepare platform-ready content for every new listing.</p></div>
                <div className="feature"><h3>{broker ? <>Organisation / contact<br />conversations</> : <>Client / lead<br />conversations</>}</h3><p>Personalised email and WhatsApp drafts, ready for review.</p></div>
              </div>
            </section>}

            {page === 'workflows' && <section id="workflows" className="page">
              <div className="pagehead"><div><div className="eyebrow">GOOD SYSTEMS MAKE SPACE FOR GOOD WORK</div><h1 className="heading">Let the details<br />take care of themselves.</h1><p className="sub">Reusable AI workflows that do the groundwork, keep you in control and ask before taking action.</p></div><div className="actions"><button className="btn light" onClick={()=>{ void loadWorkflows(); void loadOps(); void loadAll(); toast('Workflows refreshed.'); }}>Refresh</button><button className="btn" onClick={()=>go('aiworkspace')}>＋ Build workflow</button></div></div>
              <div className="wf-filters" role="tablist" aria-label="Workflow groups">{['All', ...WF_GROUPS].filter(g=>g==='All'||wfList.some(w=>w.group===g)).map(g=>(<button key={g} role="tab" aria-selected={wfGroup===g} className={'wf-chip'+(wfGroup===g?' on':'')} onClick={()=>setWfGroup(g)}>{g} <small>{g==='All'?wfList.length:wfList.filter(w=>w.group===g).length}</small></button>))}</div>
              <div className="grid wf-grid">
                {wfList.filter(w=>wfGroup==='All'||w.group===wfGroup).map(w=>(<div className="wf-card" key={w.code}>
                  <div className="wf-card-top"><span className="wf-code">{w.code}</span><span className={'pill'+(w.status==='ready'?'':' peach')}>{w.status==='ready'?'READY':`PLANNED · STAGE ${w.stage}`}</span></div>
                  <h3>{w.name}</h3><p>{w.desc}</p>
                  <div className="wf-card-foot"><small>{w.steps.length} steps · {w.group}{w.steps.some(x=>stepKind(x)==='approval')?' · approval':''}</small><button className="textlink" aria-label={`View workflow ${w.name}`} onClick={()=>{ setWfOpen(w); setWfInput(''); }}>View workflow ↗</button></div>
                </div>))}
              </div>
              {wfOpen && <div className="wf-overlay" onClick={()=>setWfOpen(null)}><div className="wf-sheet" role="dialog" aria-modal="true" aria-label={wfOpen.name} onClick={e=>e.stopPropagation()}>
                <div className="wf-card-top"><span className="wf-code">{wfOpen.code} · {wfOpen.group}</span><button className="btn light" aria-label="Close" onClick={()=>setWfOpen(null)}>✕</button></div>
                <h2 className="panel-title" style={{margin:'8px 0 6px'}}>{wfOpen.name}</h2><p className="sub" style={{marginTop:0}}>{wfOpen.desc}</p>
                <ol className="wf-steps">{wfOpen.steps.map((x,i)=>(<li key={i} className={stepKind(x)}><span>{String(i+1).padStart(2,'0')}</span><strong>{stepText(x)}</strong>{stepKind(x)==='approval'&&<em>Approval</em>}{stepKind(x)==='you'&&<em>You, on the official portal</em>}</li>))}</ol>
                <p className="sub">{wfOpen.status==='planned' ? `Planned for stage ${wfOpen.stage}. It cannot run as a playbook yet; the assistant can help you do it by hand.` : wfOpen.steps.some(x=>stepKind(x)==='approval') ? 'Nothing is sent outside your workspace until you approve it.' : 'Messages to clients pass the automatic guardrails (consent, opt-out, quiet hours).'}</p>
                {wfOpen.status==='ready' && wfOpen.needsLead && (wfOpen.code.startsWith('N')
                  ? <textarea className="search" rows={3} style={{width:'100%',margin:'4px 0 12px',resize:'vertical'}} placeholder="Deal, property or lead name, then details as 'key: value', e.g. Marina Crest sale: offer price: 2.05m, seller email: owner@example.com" value={wfInput} onChange={e=>setWfInput(e.target.value)} aria-label="Details for this workflow" />
                  : <input className="search" style={{width:'100%',margin:'4px 0 12px'}} placeholder="Which lead? Name, email or phone" value={wfInput} onChange={e=>setWfInput(e.target.value)} aria-label="Lead for this workflow" />)}
                <div className="actions">
                  {wfOpen.status==='ready' && <button className="btn" disabled={!!(wfOpen.needsLead && !wfInput.trim())} onClick={()=>{ const w=wfOpen; setWfOpen(null); setChatOpen(true); void askAi(`run ${w.code} ${w.code.startsWith('N')&&wfInput.trim()?'for ':''}${wfInput.trim()}`.trim()); setTimeout(()=>void loadOps(), 4000); }}>Run now</button>}
                  <button className="btn light" onClick={()=>{ const w=wfOpen; setWfOpen(null); setChatOpen(true); void askAi(`Help me run the "${w.name}" workflow${wfInput.trim()?` for ${wfInput.trim()}`:''}. Steps: ${w.steps.map(stepText).join('; ')}. Ask me for anything missing first and get my approval before anything is sent outside the workspace.`); }}>Run with assistant</button>
                  {wfOpen.status==='ready' && <button className="btn light" disabled={wfSaving} onClick={async()=>{ setWfSaving(true); try { const r = await api.post<any>('/v1/re/leads/workflows/install', { code: wfOpen.code }); toast(r.alreadySaved ? `${wfOpen.code} ${wfOpen.name} is already in Playbooks.` : `${wfOpen.code} ${wfOpen.name} saved to Playbooks.`); void loadWorkflows(); } catch (e:any) { toast(e?.message || 'Could not save the playbook.'); } finally { setWfSaving(false); } }}>{wfSaving?'Saving…':'Save as playbook'}</button>}
                </div>
              </div></div>}
              <div className="panel" style={{marginTop:20}} aria-label="Open cases"><div className="panel-top"><h2 className="panel-title">Open cases</h2><span className="pill">{cases.filter(c=>!['closed','closed_won','paid','handed_over','cancelled'].includes(c.status)).length} open</span></div>
                {cases.slice(0,8).map(c=>(<div className="row" key={c.id}><div><b style={{fontSize:11}}>{c.title}</b><small style={{display:'block',color:'#999',marginTop:4}}>{c.kind} · {c.status.replace(/_/g,' ')}{c.missing.length?` · missing: ${c.missing.slice(0,3).join(', ')}`:''}{Object.keys(c.numbers).length?` · ${Object.entries(c.numbers).map(([k,v])=>`${k.replace(/_/g,' ')} ${v}`).join(', ')}`:''}{c.queued?` · ${c.queued} to send`:''}{c.sent?` · ${c.sent} sent`:''}</small></div>{c.dueAt && <span className="pill peach">due {String(c.dueAt).slice(0,10)}</span>}</div>))}
                {!cases.length && <div className="row"><div><b style={{fontSize:11}}>No cases yet</b><small style={{display:'block',color:'#999',marginTop:4}}>Running a property, deal or rental workflow opens a case that keeps its documents, numbers and messages.</small></div></div>}
              </div>
              <div className="panel" style={{marginTop:20}}><div className="panel-top"><h2 className="panel-title">Your approval desk</h2><span className="pill">{(store.workspace?.actions||[]).filter(isOpenApproval).length} pending</span></div>
                {((store.workspace?.actions||[]).filter(isOpenApproval).slice(0,5)).map((a:any)=>(<div className="row" key={a.id}><div><b style={{fontSize:11}}>{a.title||a.type||'Approval required'}</b><small style={{display:'block',color:'#999',marginTop:4}}>{a.description||a.summary||a.toolName||'Review before action is taken.'}</small></div><button className="btn light" onClick={()=>go('chatactivity')}>Review</button></div>))}
                {!(store.workspace?.actions||[]).filter(isOpenApproval).length && <div className="row"><div><b style={{fontSize:11}}>No pending approvals</b><small style={{display:'block',color:'#999',marginTop:4}}>Sensitive actions will appear here before execution.</small></div></div>}
              </div>
            </section>}

            {page === 'calendar' && <section id="calendar" className="page">
              <div className="pagehead"><div><div className="eyebrow">MAKE TIME FOR THE RIGHT THINGS</div><h1 className="heading">Out and about.</h1><p className="sub">Every viewing, conversation and follow-up, in one considered view.</p></div><div className="actions"><button className="btn" onClick={()=>{ const el=document.getElementById('event-title') as HTMLInputElement|null; el?.focus(); el?.scrollIntoView({behavior:'smooth',block:'center'}); }}>＋ New appointment</button></div></div>
              <div className="panel">
                <div className="panel-top"><h2 className="panel-title">{new Date().toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2><div className="actions"><button className="btn light" onClick={()=>{ void loadAll(); toast('Calendar refreshed.'); }}>Refresh</button></div></div>
                <div className="calendar">
                  {['MON','TUE','WED','THU','FRI','SAT','SUN'].map((d,i)=>{
                    const base = new Date(); const day = new Date(base); const diff = (day.getDay()+6)%7; day.setDate(day.getDate()-diff+i);
                    const iso = day.toISOString().slice(0,10);
                    const dayEvents = events.filter((e:any)=>String(e.start||e.startTime||e.startsAt||'').slice(0,10)===iso);
                    const isToday = iso === new Date().toISOString().slice(0,10);
                    return <div className="day" key={d} style={isToday?{borderColor:'#b99ac1'}:undefined}><em>{d} {day.getDate()}{isToday?' · TODAY':''}</em>{dayEvents.slice(0,3).map((e:any)=>(<div className="event" key={e.id}>{fmtTime(e.start||e.startTime||e.startsAt)} {e.title||'Event'}</div>))}</div>;
                  })}
                </div>
              </div>
              <div className="grid two" style={{marginTop:18}}>
                <div className="panel"><h2 className="panel-title">Coming up</h2>
                  {upcoming.slice(0,6).map((e:any)=>(<div className="row" key={e.id}><span>{fmtTime(e.start||e.startTime||e.startsAt)} · {e.title||'Event'}{e.location?` · ${e.location}`:''}</span><span className="pill">{fmtDate(e.start||e.startTime||e.startsAt)}</span></div>))}
                  {!upcoming.length && <div className="row"><span style={{fontSize:11,color:'#777'}}>No upcoming events.</span></div>}
                </div>
                <div className="panel"><h2 className="panel-title">Create event</h2>
                  <div style={{display:'grid',gap:10}}>
                    <input id="event-title" className="search" style={{width:'100%'}} placeholder="Title *" value={eventForm.title} onChange={e=>setEventForm({...eventForm,title:e.target.value})} />
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                      <input className="search" style={{width:'100%'}} type="datetime-local" value={eventForm.startTime} onChange={e=>setEventForm({...eventForm,startTime:e.target.value})} />
                      <input className="search" style={{width:'100%'}} type="datetime-local" value={eventForm.endTime} onChange={e=>setEventForm({...eventForm,endTime:e.target.value})} />
                    </div>
                    <input className="search" style={{width:'100%'}} placeholder="Location" value={eventForm.location} onChange={e=>setEventForm({...eventForm,location:e.target.value})} />
                    <textarea className="search" style={{width:'100%',minHeight:70}} placeholder="Description" value={eventForm.description} onChange={e=>setEventForm({...eventForm,description:e.target.value})} />
                    <div className="actions"><button className="btn" onClick={saveEvent}>Add event</button></div>
                    <small style={{color:'#888'}}>Connect Google Calendar in Apps / Connectors for sync. No fake sync is reported.</small>
                  </div>
                </div>
              </div>
            </section>}

            {page === 'team' && <section id="team" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'LEADERSHIP, DELEGATION & PARTNERSHIPS':'TEAM & SUPPORT'}</div><h1 className="heading">{broker?<>A strong team.<br />A clear direction.</>:<>Good people.<br />Working together.</>}</h1><p className="sub">{broker?'See who leads each area, where support sits, and keep the right people connected to the right mandates.':'Find your team leader, colleagues and support contacts. Keep your team details up to date.'}</p></div><div className="actions"><button className="btn" onClick={()=>{ setEditingTeam(null); setTeamForm({name:'',email:'',roleTitle:'Agent',phone:'',status:'active',notes:''}); document.getElementById('team-editor')?.scrollIntoView({behavior:'smooth'}); }}>＋ Invite teammate</button></div></div>
              <div className="panel" style={{padding:0,overflow:'hidden'}}>
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:0}}>
                  {team.map((m:any, idx:number)=>{
                    const colors=['','#dce7df','#eddfd6','#efe0f4','#e7eef5'];
                    return <div key={m.id} style={{padding:24,borderRight:'1px solid #ebe7eb',borderBottom:'1px solid #ebe7eb',minWidth:0}}>
                      <div className="personpic" style={{width:54,height:54,fontSize:20,background:colors[idx%colors.length]||undefined}}>{String(m.name||'T').split(/\s+/).slice(0,2).map((s:string)=>s[0]).join('').toUpperCase()}</div>
                      <h2 className="panel-title" style={{margin:'13px 0 4px'}}>{m.name}</h2>
                      <p className="meta">{m.roleTitle||m.role||'Team member'}{m.access==='manager'?' · manager access':''}{m.email?` · ${m.email}`:''}</p>
                      <div style={{marginTop:10}}><span className={"pill "+(m.status==='active'?'':'purple')}>{m.status||'active'}</span></div>
                      {m.notes ? <p style={{fontSize:10,color:'#777',lineHeight:1.7,marginTop:10}}>{m.notes}</p> : null}
                      <div style={{display:'flex',gap:10,marginTop:14}}>
                        <button className="textlink" onClick={()=>editTeam(m)}>Edit</button>
                        <button className="textlink" style={{color:'#a16f61'}} onClick={()=>deleteTeam(m.id)}>Remove</button>
                      </div>
                    </div>;
                  })}
                  {!team.length && <div style={{padding:28,gridColumn:'1 / -1'}}><h2 className="panel-title">No team members yet</h2><p style={{fontSize:11,color:'#777',lineHeight:1.8,marginTop:8}}>Add real team members for this owner. No sample people are fabricated.</p></div>}
                </div>
                <div id="team-editor" style={{padding:24,borderTop: team.length ? '1px solid #e6e0e6' : 0,background:'#fcfafc'}}>
                  <div className="panel-top" style={{marginBottom:16}}><h2 className="panel-title">{editingTeam?'Edit team member':'Add team member'}</h2>{editingTeam && <button className="textlink" onClick={()=>{setEditingTeam(null); setTeamForm({name:'',email:'',roleTitle:'Agent',phone:'',status:'active',notes:''});}}>Cancel edit</button>}</div>
                  <div style={{display:'grid',gap:10}}>
                    <input className="search" style={{width:'100%'}} placeholder="Name *" value={teamForm.name} onChange={e=>setTeamForm({...teamForm,name:e.target.value})} />
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                      <input className="search" style={{width:'100%'}} placeholder="Email" value={teamForm.email} onChange={e=>setTeamForm({...teamForm,email:e.target.value})} />
                      <input className="search" style={{width:'100%'}} placeholder="Phone" value={teamForm.phone} onChange={e=>setTeamForm({...teamForm,phone:e.target.value})} />
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
                      <input className="search" style={{width:'100%'}} placeholder="Role / title" value={teamForm.roleTitle} onChange={e=>setTeamForm({...teamForm,roleTitle:e.target.value})} />
                      <select className="search" style={{width:'100%'}} value={teamForm.status} onChange={e=>setTeamForm({...teamForm,status:e.target.value})}><option value="active">Active</option><option value="invited">Invited</option><option value="inactive">Inactive</option></select>
                      <select className="search" style={{width:'100%'}} aria-label="Lead access" value={teamForm.access||'agent'} onChange={e=>setTeamForm({...teamForm,access:e.target.value})}><option value="agent">Access: assigned leads</option><option value="manager">Access: manager (all leads)</option></select>
                    </div>
                    <textarea className="search" style={{width:'100%',minHeight:70}} placeholder="Notes / focus" value={teamForm.notes} onChange={e=>setTeamForm({...teamForm,notes:e.target.value})} />
                    <div className="actions"><button className="btn" onClick={saveTeam}>{editingTeam?'Save changes':'Add member'}</button></div>
                  </div>
                </div>
              </div>
            </section>}

            {page === 'documents' && <section id="documents" className="page">
              <div className="pagehead"><div><div className="eyebrow">EVERY DETAIL, IN ITS RIGHT PLACE</div><h1 className="heading">{broker?<>The fine print,<br />made simple.</>:<>Documents,<br />in good order.</>}</h1><p className="sub">{broker?'Keep contracts, proposals and key documents easy to find and ready when decisions need to be made.':'Keep property brochures, client documents, offer paperwork and transaction files together and easy to retrieve.'}</p></div><div className="actions"><button className="btn" onClick={()=>{ const el=document.getElementById('re-file-input') as HTMLInputElement|null; el?.click(); }}>↑ Upload document</button><input id="re-file-input" type="file" style={{display:'none'}} onChange={async (e)=>{ const f=e.target.files?.[0]; if(!f) return; try { await store.uploadChatFile(f); await store.refreshFiles?.(); toast('Document uploaded.'); } catch(err:any){ toast(err?.message||'Upload failed.'); } (e.target as HTMLInputElement).value=''; }} /></div></div>
              <div className="grid stats">
                <div className="stat"><span className="cap">Documents</span><strong>{(store.workspace?.files||[]).length}</strong><small>Workspace files</small></div>
                <div className="stat"><span className="cap">Needs review</span><strong>{String((store.workspace?.files||[]).filter((f:any)=>String(f.status||'').includes('pending')||String(f.status||'').includes('review')).length).padStart(2,'0')}</strong><small>Awaiting attention</small></div>
                <div className="stat"><span className="cap">Recent uploads</span><strong>{String((store.workspace?.files||[]).filter((f:any)=> (Date.now()-new Date(f.createdAt||0).getTime()) < 30*86400000).length).padStart(2,'0')}</strong><small>Last 30 days</small></div>
                <div className="stat"><span className="cap">Storage type</span><strong>{(store.workspace?.files||[]).length ? 'Live' : '—'}</strong><small>Real workspace data</small></div>
              </div>
              <div className="panel"><div className="panel-top"><h2 className="panel-title">Recent documents</h2><span className="pill">{(store.workspace?.files||[]).length}</span></div>
                {(store.workspace?.files||[]).map((f:any)=>(<div className="row" key={f.id}><div className="person"><div className="workflow-icon">▤</div><div><b>{f.name||f.filename||'File'}</b><small>{f.mimeType||f.type||'document'} {f.sizeBytes?`· ${Math.round(Number(f.sizeBytes)/1024)} KB`:''} · {fmtDate(f.createdAt)}</small></div></div><span className="pill">{f.status||'stored'}</span></div>))}
                {!(store.workspace?.files||[]).length && <div className="row"><div><b style={{fontSize:11}}>No documents yet</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Upload a document or attach files in chat; real workspace files appear here.</small></div></div>}
              </div>
            </section>}

            {page === 'reports' && <section id="reports" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'A CLEARER PICTURE OF THE BUSINESS':'MY PERFORMANCE'}</div><h1 className="heading">{broker?<>Numbers with<br />a bigger story.</>:<>Know where you stand.<br />Then go further.</>}</h1><p className="sub">All figures below are computed from real records in this workspace (no hardcoded metrics).</p></div></div>
              {analytics && <div className="panel" id="sales-dashboard" style={{marginBottom:18}}>
                <div className="panel-top"><h2 className="panel-title">Sales dashboard · AI vs human</h2><select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Dashboard period" value={anDays} onChange={e=>setAnDays(Number(e.target.value))}>{[7,30,90,365].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></div>
                <div className="grid stats" style={{margin:'0 0 14px'}}>
                  <div className="stat"><span className="cap">New leads</span><strong>{analytics.leads.created}</strong><small>{analytics.leads.won} won · {analytics.leads.conversionRate==null?'—':`${Math.round(analytics.leads.conversionRate*100)}%`} conversion</small></div>
                  <div className="stat"><span className="cap">Speed to lead</span><strong>{analytics.speedToLead.medianMinutes==null?'—':`${analytics.speedToLead.medianMinutes<1?'<1':Math.round(analytics.speedToLead.medianMinutes)} min`}</strong><small>{analytics.speedToLead.withinSlaRate==null?'No responses yet':`${Math.round(analytics.speedToLead.withinSlaRate*100)}% within 5 min`} · {analytics.speedToLead.openBreaches} overdue</small></div>
                  <div className="stat"><span className="cap">Actions · AI / human</span><strong>{analytics.aiVsHuman.aiActions} / {analytics.aiVsHuman.humanActions}</strong><small>{Object.entries(analytics.aiVsHuman.sends||{}).map(([k,v])=>`${v} ${String(k).replace('_',' ')}`).join(' · ') || 'No messages yet'}{analytics.delivery && Object.keys(analytics.delivery).length>0 && ` · ${['delivered','read','failed'].filter(k=>analytics.delivery[k]).map(k=>`${analytics.delivery[k]} ${k}`).join(' · ')}`}</small></div>
                  <div className="stat"><span className="cap">Lead workflows</span><strong>{analytics.workflows.runs}</strong><small>{analytics.workflows.succeeded} succeeded · {analytics.workflows.failed} failed</small></div>
                  {analytics.revenue && <div className="stat" id="revenue-stat"><span className="cap">Won revenue</span><strong>{money(analytics.revenue.wonValueAed)}</strong><small>{analytics.revenue.wonDeals} deals · {analytics.revenue.aiTouchedShare==null?'—':`${Math.round(analytics.revenue.aiTouchedShare*100)}% AI-touched (${money(analytics.revenue.aiTouchedValueAed)})`}</small></div>}
                </div>
                {analytics.trends?.length>0 && (()=>{ const t=analytics.trends; const max=Math.max(1,...t.map((w:any)=>w.leads)); const fmt=(d:string)=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}); return (
                  <div id="weekly-trend" style={{margin:'0 0 16px'}}>
                    <b style={{fontSize:11}}>New leads per week</b>
                    {/* One series: slot-1 blue, no legend; values live in the tooltip and the table below. */}
                    <div role="img" aria-label={`New leads per week: ${t.map((w:any)=>`${fmt(w.week)} ${w.leads}`).join(', ')}`} style={{display:'flex',alignItems:'flex-end',gap:2,height:96,borderBottom:'1px solid #ddd',margin:'8px 0 4px'}}>
                      {t.map((w:any)=>(<div key={w.week} title={`Week of ${fmt(w.week)}: ${w.leads} new leads, ${w.won} won, ${w.aiActions} AI / ${w.humanActions} human actions, ${w.sent} messages sent`} style={{flex:1,height:'100%',display:'flex',alignItems:'flex-end',cursor:'default'}}><div style={{width:'100%',maxWidth:28,margin:'0 auto',height:`${(w.leads/max)*100}%`,minHeight:w.leads?2:0,background:'#257de0',borderRadius:'4px 4px 0 0'}} /></div>))}
                    </div>
                    <div aria-hidden="true" style={{display:'flex',gap:2,fontSize:9,color:'#888'}}>{t.map((w:any,i:number)=>(<span key={w.week} style={{flex:1,textAlign:'center'}}>{t.length<=8||i%2===(t.length-1)%2?fmt(w.week):''}</span>))}</div>
                    <small style={{fontSize:9,color:'#888'}}>Tallest bar = {max} {max===1?'lead':'leads'} · hover a bar for the week's details</small>
                    <details><summary style={{fontSize:11,cursor:'pointer'}}>Table view</summary>
                      <table className="table" style={{fontSize:11}}><thead><tr><th>Week of</th><th>New leads</th><th>Won</th><th>AI actions</th><th>Human actions</th><th>Sent</th></tr></thead>
                        <tbody>{t.map((w:any)=>(<tr key={w.week}><td>{fmt(w.week)}</td><td>{w.leads}</td><td>{w.won}</td><td>{w.aiActions}</td><td>{w.humanActions}</td><td>{w.sent}</td></tr>))}</tbody></table></details>
                  </div>); })()}
                <div className="grid two">
                  <div><b style={{fontSize:11}}>Pipeline</b>{Object.entries(analytics.funnel).filter(([,n]:any)=>n>0).map(([st,n]:any)=>(<div className="row" key={st}><span style={{fontSize:11,textTransform:'capitalize'}}>{st}</span><b style={{fontSize:12}}>{n}</b></div>))}{!Object.values(analytics.funnel).some((n:any)=>n>0) && <div className="row"><span style={{fontSize:11,color:'#777'}}>No leads yet.</span></div>}</div>
                  <div><b style={{fontSize:11}}>Sources</b>{analytics.sources.map((x:any)=>(<div className="row" key={x.source}><span style={{fontSize:11,textTransform:'capitalize'}}>{x.source}</span><small>{x.leads} leads · {x.won} won</small></div>))}
                    <b style={{fontSize:11,display:'block',marginTop:12}}>Team</b>{analytics.team.map((m:any)=>(<div className="row" key={m.userId}><span style={{fontSize:11}}>{m.name}</span><small>{m.active} active · {m.won} won · {m.assigned} total</small></div>))}</div>
                </div>
                {broker && analytics.areas?.length>0 && (()=>{ const max=Math.max(1,...analytics.areas.map((x:any)=>x.activeLeads)); return <div id="area-view" style={{marginTop:16}}><b style={{fontSize:11}}>Areas · demand vs stock</b><small style={{display:'block',color:'#777',fontSize:10,margin:'4px 0 8px'}}>From your listings' areas; darker = more active leads asking for that area.</small>
                  <AreaMap areas={analytics.areas} map={analytics.map} />
                  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:8}}>{analytics.areas.map((x:any)=>(<div key={x.area} style={{borderRadius:12,padding:'10px 12px',border:'1px solid #e3dbe4',background:`rgba(150,110,170,${(0.06+0.34*x.activeLeads/max).toFixed(2)})`}}><b style={{fontSize:11,display:'block'}}>{x.area}</b><small style={{fontSize:10,display:'block',marginTop:4,color:'#4f4553'}}>{x.activeLeads} active leads · {x.available}/{x.listings} available</small><small style={{fontSize:10,display:'block',color:'#4f4553'}}>{x.openDeals} open deals · {x.wonDeals} won</small></div>))}</div></div>; })()}
              </div>}
              <div className="grid stats">
                <div className="stat"><span className="cap">Leads</span><strong>{leads.length}</strong><small>{activeLeads} active</small></div>
                <div className="stat"><span className="cap">Properties</span><strong>{properties.length}</strong><small>{properties.filter((p:any)=>String(p.status)==='available').length} available</small></div>
                <div className="stat"><span className="cap">Deals</span><strong>{deals.length}</strong><small>{dealsInProgress} in progress</small></div>
                <div className="stat"><span className="cap">Pipeline</span><strong>{money(deals.reduce((s:number,d:any)=>s+Number(d.valueAed||0),0))}</strong><small>Recorded value</small></div>
              </div>
              <div className="grid two">
                <div className="panel"><div className="panel-top"><h2 className="panel-title">Sales performance</h2><span className="pill">REAL DATA</span></div>
                  <div className="chart">{(() => { const vals=['new','contacted','qualified','nurturing','viewing','offer','closing','won','lost'].map(stage=>leads.filter((l:any)=>String(l.stage||'').toLowerCase()===stage).length); const max=Math.max(1,...vals); return vals.map((v,i)=><i key={i} style={{height:`${Math.max(8, Math.round((v/max)*100))}%`}} title={String(v)} />); })()}</div>
                  <div className="chartlabels"><span>New</span><span>Contacted</span><span>Qualified</span><span>Viewing</span><span>Negotiation</span><span>Won</span><span>Lost</span></div>
                </div>
                <div className="panel"><h2 className="panel-title">Pipeline by stage</h2>
                  {['new','contacted','qualified','nurturing','viewing','offer','closing','won','lost'].map(stage=>{ const n=leads.filter((l:any)=>String(l.stage||'').toLowerCase()===stage).length; return <div className="row" key={stage}><span style={{fontSize:11,textTransform:'capitalize'}}>{stage}</span><b style={{fontSize:12}}>{n}</b></div>; })}
                </div>
              </div>
              <div className="grid two" style={{marginTop:18}}>
                <div className="panel"><h2 className="panel-title">Property status</h2>
                  {['available','listed','reserved','sold','rented','off_market'].map(status=>{ const n=properties.filter((p:any)=>String(p.status||'')===status).length; return <div className="row" key={status}><span style={{fontSize:11,textTransform:'capitalize'}}>{status.replace('_',' ')}</span><b style={{fontSize:12}}>{n}</b></div>; })}
                </div>
                <div className="panel"><h2 className="panel-title">Deal summary</h2>
                  <div className="row"><span>Open deals</span><b>{deals.filter((d:any)=>!['won','lost','closed'].includes(String(d.stage||'').toLowerCase())).length}</b></div>
                  <div className="row"><span>Won deals</span><b>{deals.filter((d:any)=>String(d.stage||'').toLowerCase()==='won').length}</b></div>
                  <div className="row"><span>Total pipeline</span><b>{money(deals.reduce((s:number,d:any)=>s+Number(d.valueAed||0),0))}</b></div>
                  <div className="row"><span>Total commission</span><b>{money(deals.reduce((s:number,d:any)=>s+Number(d.commissionAed||0),0))}</b></div>
                </div>
              </div>
            </section>}

            {page === 'identity' && <section id="identity" className="page">
              <div className="pagehead"><div><div className="eyebrow">THE CHARACTER OF YOUR AI PARTNER</div><h1 className="heading">{broker?<>A strategic partner.<br />A consistent voice.</>:<>A helpful partner.<br />Every step of the way.</>}</h1><p className="sub">{broker?'Shape how your AI assistant supports leadership work, client communication and the standards of your brokerage.':'Shape how your AI assistant helps qualify leads, match properties, prepare follow-ups and organise your sales day.'}</p></div></div>
              <div className="grid two">
                <div className="panel" style={{background:'#efe0f4'}}>
                  <div style={{font:'48px var(--serif)'}}>A.</div>
                  <h2 className="panel-title" style={{fontSize:32, margin:'10px 0 10px'}}>{broker?'Meet the voice of your brokerage.':'Meet your property co-pilot.'}</h2>
                  <p style={{fontSize:11,lineHeight:1.8,color:'#706472'}}>Thoughtful, proactive and grounded in the way your team works. Your assistant helps prepare the work; you stay in charge of every important decision.</p>
                  <div style={{marginTop:18,display:'grid',gap:10}}>
                    <div className="row"><span>Assistant name</span><b>{store.agent?.identity?.name || 'Avery'}</b></div>
                    <div className="row"><span>Tone</span><b style={{textTransform:'capitalize'}}>{store.agent?.identity?.tone || 'warm'}</b></div>
                    <div className="row"><span>Workspace role</span><b>{broker?'Broker / Principal':'Agent'}</b></div>
                  </div>
                </div>
                <div className="panel">
                  <div className="panel-top"><h2 className="panel-title">Your assistant’s character</h2><span className="pill purple">SHARED</span></div>
                  <IdentityEditor store={store} toast={toast} />
                </div>
              </div>
            </section>}

            {page === 'aiworkspace' && <section id="aiworkspace" className="page ai-chat-page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'YOUR EXECUTIVE INTELLIGENCE PARTNER':'YOUR PERSONAL SALES & OPERATIONS PARTNER'}</div><h1 className="heading">A clearer way<br />to think bigger.</h1><p className="sub">{broker?'Ask Avery to research, compare, draft and turn business context into clear next steps.':'Ask Avery for help with leads, follow-ups, listings and next best actions — all in one workspace.'}</p></div></div>
              <div className="panel ai-chat-box" style={{padding:0,overflow:'hidden'}}>
                <ChatScreen embedded />
              </div>
            </section>}

            {page === 'chatactivity' && <section id="chatactivity" className="page">
              <div className="pagehead"><div><div className="eyebrow">YOUR EXECUTIVE WORK HISTORY</div><h1 className="heading">Good thinking,<br />kept close.</h1><p className="sub">Return to previous research, decisions, drafts and actions — all in one place.</p></div><div className="actions"><button className="btn light" onClick={()=>{ void loadAll(); toast('Activity refreshed.'); }}>Refresh</button></div></div>
              <div className="panel" style={{marginBottom:18}}><div className="panel-top"><h2 className="panel-title">Chat sessions</h2><button className="btn light" onClick={async()=>{ const id = await store.newThread?.({ name:`Session ${(store.threads||[]).filter((t:any)=>!t.archived).length+1}`, select:true }); if (id) setChatOpen(true); }}>New session</button></div>
                {(store.threads||[]).filter((t:any)=>!t.archived).slice().sort((x:any,y:any)=>String(y.updatedAt||'').localeCompare(String(x.updatedAt||''))).slice(0,20).map((t:any)=>{ const last=[...(t.messages||[])].reverse().find((m:any)=>m.text); return <div className="row" key={t.id}><div><b style={{fontSize:11}}>{t.name||t.title||'Session'}{t.id===store.threadId?' · current':''}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{String(last?.text||'No messages yet').slice(0,110)}</small></div><span style={{display:'flex',gap:8,alignItems:'center'}}><small style={{fontSize:10,color:'#888'}}>{t.updatedAt?`${fmtDate(t.updatedAt)} ${fmtTime(t.updatedAt)}`:''}</small><button className="textlink" onClick={()=>{ store.setThreadId?.(t.id); setChatOpen(true); }}>Open</button></span></div>; })}
                {!(store.threads||[]).length && <div className="row"><span style={{fontSize:11,color:'#777'}}>No chat sessions yet.</span></div>}
              </div>
              <div className="panel"><div className="panel-top"><h2 className="panel-title">Chat activity</h2><span className="pill">{activity.length}</span></div>
                {recentActivity.map((a:any,idx:number)=>(<div className="row" key={a.id||idx}><div><b style={{fontSize:11}}>{a.title||a.kind||'Activity'}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{a.detail||a.subtitle||''}</small></div><span style={{fontSize:10,color:'#888'}}>{fmtDate(a.createdAt||a.at)} {fmtTime(a.createdAt||a.at)}</span></div>))}
                {!recentActivity.length && <div className="row"><div><b style={{fontSize:11}}>No activity yet</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Actions you take will appear here.</small></div></div>}
              </div>
            </section>}

            {page === 'browser' && <section id="browser" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'RESEARCH BEYOND YOUR WORKSPACE':'RESEARCH BEYOND YOUR MY WORKSPACE'}</div><h1 className="heading">Look further.<br />Decide with context.</h1><p className="sub">{broker?'A dedicated research space for markets, companies, neighbourhoods and opportunities.':'Research neighbourhoods, property details, comparable listings, local amenities and client questions before your next conversation.'}</p></div><span className="pill purple">Browser module</span></div>
              <div className="panel research-panel"><div className="eyebrow">{broker?'EXECUTIVE RESEARCH':'PROPERTY RESEARCH'}</div><h2 className="panel-title" style={{fontSize:30}}>{broker?'What should we look into?':'What would you like to research?'}</h2>
                <div className="research-search"><input id="researchInput" className="search" style={{flex:1,minWidth:0}} placeholder={broker?'Search an organisation, market, development or opportunity…':'Search an area, developer, project or market question...'} onKeyDown={(e)=>{ if(e.key==='Enter'){ e.preventDefault(); (document.getElementById('researchBtn') as HTMLButtonElement|null)?.click(); } }} /><button className="btn" id="researchBtn" onClick={async()=>{ try { const input = (document.getElementById('researchInput') as HTMLInputElement|null)?.value || 'https://www.google.com'; const url = input.startsWith('http') ? input : `https://www.google.com/search?q=${encodeURIComponent(input)}`; await store.createBrowser(url,'browser'); toast('Browser session started.'); } catch(e:any){ toast(e?.message||'Could not start browser session.'); } }}>Research ↗</button></div>
                <div className="research-shortcuts" style={{marginTop:16}}>{(broker?['Investment trends','Development activity','Comparable transactions','Client & partner research']:['Property prices and trends in a neighbourhood','New listings matching a buyer\'s requirements','Comparable properties and recent sales','Schools, transport and amenities']).map((c)=>(<button key={c} onClick={()=>{ const el=document.getElementById('researchInput') as HTMLInputElement|null; if(el) el.value=c; }}>{c}</button>))}</div>
              </div>
              <div className="grid two" style={{marginTop:18}}>
                <div className="panel"><h2 className="panel-title">Research collections</h2>
                  {(broker?['Institutional investment landscape','Development pipeline watchlist','Institutional investor map','Key account briefing notes']:['Client shortlist research','Area and project comparisons','Viewing preparation notes','Market snapshots']).map((x)=>(<div className="row" key={x}><span>{x}</span><button className="textlink" onClick={()=>{ const el=document.getElementById('researchInput') as HTMLInputElement|null; if(el){ el.value=x; el.focus(); } }}>Open</button></div>))}
                </div>
                <div className="panel"><div className="panel-top"><h2 className="panel-title">Browser sessions</h2></div>
                  {(store.workspace?.browsers||[]).length ? (store.workspace?.browsers||[]).map((s:any)=>(<div className="row" key={s.id}><div><b style={{fontSize:11}}>{s.title||s.url||'Browser session'}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{s.url||''}</small></div><span className="pill">{s.status||s.mode||'session'}</span></div>)) : <div className="row"><div><b style={{fontSize:11}}>No browser sessions</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Start a session to use shared browser workspace.</small></div></div>}
                </div>
              </div>
            </section>}

            {page === 'apps' && <section id="apps" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'YOUR CONNECTED BUSINESS':'YOUR CONNECTED WORK TOOLS'}</div><h1 className="heading">Everything,<br />in conversation.</h1><p className="sub">{broker?'Connect the services your brokerage uses so Avery can work with real context.':'Connect the tools you use to manage clients, property files, emails, appointments and daily sales work.'}</p></div><button className="btn light" disabled={conns.loading} onClick={()=>void loadConns(true)}>{conns.loading?'Refreshing…':'↻ Refresh connections'}</button></div>
              <div className="grid three">
                {conns.items.map((c:any)=>{
                  const sym = (c.name||c.provider||'?').slice(0,1).toUpperCase();
                  const connected = !!c.connected;
                  return <div className="panel app-card" key={c.provider}><div><div className="app-symbol">{sym}</div><h3 style={{margin:'10px 0 6px',font:'22px/1.2 var(--serif)'}}>{c.name||c.provider}</h3><p style={{fontSize:11,color:'#777',lineHeight:1.7,margin:'0 0 12px'}}>{c.description||c.category||'Connector'}</p><div style={{marginBottom:12}}><span className={"pill "+(connected?'green':'peach')}>{connected?'Connected':c.configured===false?'Needs setup':'Not connected'}</span></div></div><div>{connected ? <button className="btn light" disabled={conns.busy===c.provider} onClick={()=>void disconnectApp(c)}>Disconnect</button> : <button className="btn light" disabled={conns.busy===c.provider} onClick={()=>void connectApp(c)}>{conns.busy===c.provider?'Connecting…':'Connect'}</button>}</div></div>;
                })}
                {!conns.items.length && <div className="panel" style={{gridColumn:'1 / -1'}}><h2 className="panel-title">{conns.loading?'Loading connectors…':'No connectors loaded'}</h2><p style={{fontSize:11,color:'#777',lineHeight:1.8,marginTop:8}}>{conns.error || 'Refresh to load the real connector catalog from the backend.'}</p></div>}
              </div>
              <p className="demo-note" style={{fontSize:10,color:'#888',marginTop:16}}>Connection state is backend-reported. Google/Composio OAuth may require external credentials; no fake connected state is shown.</p>
            </section>}

            {page === 'management' && <section id="management" className="page">
              <div className="pagehead"><div><div className="eyebrow">{broker?'CONTROL THE WAY YOUR BROKERAGE WORKS':'MANAGE YOUR WORKSPACE'}</div><h1 className="heading">{broker?<>A thoughtful<br />operating system.</>:<>A workspace that<br />works for you.</>}</h1><p className="sub">Manage your profile, connected services, access and workspace preferences.</p></div><button className="btn" onClick={()=>go('team')}>＋ Invite user</button></div>
              <div className="grid two">
                <div className="panel"><h2 className="panel-title">People & access</h2>
                  <div className="row"><div><b>{name}</b><small>{broker?'Brokerage principal · Full access':'Property advisor · Agent access'}</small></div><span className="pill">{broker?'Principal':'Agent'}</span></div>
                  {team.slice(0,3).map((m:any)=>(<div className="row" key={m.id}><div><b>{m.name}</b><small>{m.roleTitle||m.role||'Team member'}</small></div><span className="pill">{m.status||'active'}</span></div>))}
                  {!team.length && <div className="row"><span style={{fontSize:11,color:'#777'}}>No team members added yet.</span></div>}
                  <button className="textlink" onClick={()=>go('team')}>Manage roles & permissions ↗</button>
                </div>
                <div className="panel"><h2 className="panel-title">Sign-in & security</h2>
                  <div className="row"><span>Google sign-in</span><span className="pill">{(window as any).__helmGoogleConfigured ? 'Configured' : 'Backend setup required'}</span></div>
                  <div className="row"><span>Session</span><span className="pill green">Active</span></div>
                  <div className="row"><span>Email</span><small>{store.workspace?.user?.email || '—'}</small></div>
                  <p style={{fontSize:10,color:'#888',lineHeight:1.7,marginTop:12}}>Sign out clears the local session and returns to the HelmUI landing/login screen.</p>
                  <div className="actions"><button className="btn" onClick={async()=>{ await store.signOut(); }}>Sign out</button></div>
                </div>
                <div className="panel"><h2 className="panel-title">Workspace preferences</h2>
                  <div className="row"><span>Workspace role</span><span className="pill">{broker?'Broker / Principal':'Agent'}</span></div>
                  <div className="row"><span>Brokerage profile</span><button className="textlink" onClick={()=>go('identity')}>Open identity ↗</button></div>
                  <div className="actions"><button className="btn light" onClick={async()=>{ try { await api.patch('/v1/me/preferences',{workspaceRole:'agent'}); location.reload(); } catch(e:any){ toast(e?.message||'Could not switch role.'); } }}>Agent workspace</button><button className="btn light" onClick={async()=>{ try { await api.patch('/v1/me/preferences',{workspaceRole:'broker'}); location.reload(); } catch(e:any){ toast(e?.message||'Could not switch role.'); } }}>Broker workspace</button></div>
                </div>
                <div className="panel" id="lead-automation" style={{gridColumn:'1 / -1'}}><div className="panel-top"><h2 className="panel-title">Lead automation</h2><span className={"pill "+(leadCfg?.settings?.paused?'peach':'green')}>{!leadCfg ? 'Loading' : leadCfg.settings.paused ? 'Paused' : 'Active'}</span></div>
                  <p style={{fontSize:11,color:'#777',lineHeight:1.7,margin:'0 0 10px'}}>Helm runs lead work on its own. Every message first passes automatic checks: pause switch, consent/opt-out, valid contact, open lead, send window and daily cap.</p>
                  {leadCfg && <>
                    <div className="row"><div><b style={{fontSize:11}}>Ask me before messaging a client</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Helm prepares each first reply and waits for your Approve in chat. Off: it sends on its own after the safety checks.</small></div><button data-testid="ask-before-send" className={"btn"+(leadCfg.settings.askBeforeSend?'':' light')} aria-pressed={!!leadCfg.settings.askBeforeSend} onClick={()=>saveLeadCfg({askBeforeSend:!leadCfg.settings.askBeforeSend}, leadCfg.settings.askBeforeSend?'Helm will send on its own after the safety checks.':'Helm will ask you before messaging a client.')}>{leadCfg.settings.askBeforeSend?'On':'Off'}</button></div>
                    <div className="row"><div><b style={{fontSize:11}}>Pause all lead automation</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Stops every outgoing lead message immediately.</small></div><button className={"btn"+(leadCfg.settings.paused?'':' light')} aria-pressed={leadCfg.settings.paused} onClick={()=>saveLeadCfg({paused:!leadCfg.settings.paused}, leadCfg.settings.paused?'Lead automation resumed.':'Lead automation paused.')}>{leadCfg.settings.paused?'Resume':'Pause'}</button></div>
                    <div className="row"><div><b style={{fontSize:11}}>Send window</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{leadCfg.settings.timezone}</small></div><span style={{display:'flex',gap:6,alignItems:'center'}}>
                      <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Send window start" value={leadCfg.settings.sendStartHour} onChange={e=>saveLeadCfg({sendStartHour:Number(e.target.value)})}>{Array.from({length:24},(_,h)=><option key={h} value={h}>{String(h).padStart(2,'0')}:00</option>)}</select>
                      <span style={{fontSize:11}}>to</span>
                      <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Send window end" value={leadCfg.settings.sendEndHour} onChange={e=>saveLeadCfg({sendEndHour:Number(e.target.value)})}>{Array.from({length:24},(_,h)=>h+1).map(h=><option key={h} value={h}>{String(h).padStart(2,'0')}:00</option>)}</select></span></div>
                    <div className="row"><b style={{fontSize:11}}>Max messages per lead per day</b><select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Max messages per lead per day" value={leadCfg.settings.maxSendsPer24h} onChange={e=>saveLeadCfg({maxSendsPer24h:Number(e.target.value)})}>{[1,2,3,4,5,6,8,10].map(n=><option key={n} value={n}>{n}</option>)}</select></div>
                    <div className="row"><b style={{fontSize:11}}>New lead assignment</b><select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="New lead assignment" value={leadCfg.settings.assignMode} onChange={e=>saveLeadCfg({assignMode:e.target.value})}><option value="lowest_load">Team member with fewest open leads</option><option value="owner_only">Keep with me</option></select></div>
                    <div style={{marginTop:10}}><b style={{fontSize:11}}>Routing rules</b><small style={{display:'block',color:'#999',fontSize:9,margin:'4px 0 8px'}}>If a lead's requirement mentions the keyword, assign it to that person first.</small>
                      {(leadCfg.settings.assignRules||[]).map((r:any,i:number)=>(<div className="row" key={i}><span style={{fontSize:11}}>"{r.keyword}" → {(leadCfg.assignees||[]).find((a:any)=>a.userId===r.assignedUserId)?.name || 'Me'}</span><button className="textlink" onClick={()=>saveLeadCfg({assignRules:leadCfg.settings.assignRules.filter((_:any,j:number)=>j!==i)})}>Remove</button></div>))}
                      <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}><input className="search" style={{minWidth:0,width:220,flex:'none'}} aria-label="Rule keyword" placeholder="Keyword, e.g. Marina" value={ruleDraft.keyword} onChange={e=>setRuleDraft({...ruleDraft,keyword:e.target.value})} />
                        <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule assignee" value={ruleDraft.assignedUserId} onChange={e=>setRuleDraft({...ruleDraft,assignedUserId:e.target.value})}><option value="">Me</option>{(leadCfg.assignees||[]).map((a:any)=><option key={a.userId} value={a.userId}>{a.name}</option>)}</select>
                        <button className="btn light" disabled={ruleDraft.keyword.trim().length<2} onClick={async()=>{ await saveLeadCfg({assignRules:[...(leadCfg.settings.assignRules||[]),{keyword:ruleDraft.keyword.trim(),assignedUserId:ruleDraft.assignedUserId||'me'}]}); setRuleDraft({keyword:'',assignedUserId:''}); }}>Add rule</button></div></div>
                    <div style={{marginTop:14}} id="automation-rules"><b style={{fontSize:11}}>Automation rules</b><small style={{display:'block',color:'#777',fontSize:10,margin:'4px 0'}}>Helm applies these in order, with the same guardrails. Pausing lead automation pauses rules too.</small>
                      {(leadCfg.settings.automationRules||[]).map((r:any)=>(<div className="row" key={r.id}><span style={{fontSize:11}}>{ruleText(r)}</span><button className="textlink" style={{color:'#a16f61'}} onClick={()=>saveLeadCfg({automationRules:leadCfg.settings.automationRules.filter((x:any)=>x.id!==r.id)},'Rule removed.')}>Remove</button></div>))}
                      <div className="row" style={{gap:6,flexWrap:'wrap'}}><span style={{fontSize:11}}>When</span>
                        <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule event" value={ruleForm.event} onChange={e=>setRuleForm({...ruleForm,event:e.target.value})}><option value="lead_created">a lead is created</option><option value="stage_changed">stage becomes</option><option value="reply_intent">the lead replies</option></select>
                        {ruleForm.event==='lead_created' && <><input className="search" style={{width:110,flex:'none'}} aria-label="Rule source" placeholder="source (any)" value={ruleForm.source} onChange={e=>setRuleForm({...ruleForm,source:e.target.value})} /><input className="search" style={{width:120,flex:'none'}} aria-label="Automation rule keyword" placeholder="keyword (any)" value={ruleForm.keyword} onChange={e=>setRuleForm({...ruleForm,keyword:e.target.value})} /></>}
                        {ruleForm.event==='stage_changed' && <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule stage" value={ruleForm.stage} onChange={e=>setRuleForm({...ruleForm,stage:e.target.value})}>{[...OPEN_STAGES,'won','lost'].map(x=><option key={x} value={x}>{x}</option>)}</select>}
                        {ruleForm.event==='reply_intent' && <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule intent" value={ruleForm.intent} onChange={e=>setRuleForm({...ruleForm,intent:e.target.value})}>{INTENTS.map(x=><option key={x} value={x}>{x.replace('_',' ')}</option>)}</select>}
                        <span style={{fontSize:11}}>then</span>
                        <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule action" value={ruleForm.action} onChange={e=>setRuleForm({...ruleForm,action:e.target.value,value:''})}><option value="set_next_action">set next action</option><option value="assign">assign to</option><option value="set_stage">move to stage</option><option value="send_message">send message</option><option value="take_over">hand to a person</option></select>
                        {ruleForm.action==='assign' && <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule value" value={ruleForm.value} onChange={e=>setRuleForm({...ruleForm,value:e.target.value})}><option value="">Me</option>{(leadCfg.assignees||[]).map((a:any)=><option key={a.userId} value={a.userId}>{a.name}</option>)}</select>}
                        {ruleForm.action==='set_stage' && <select className="search" style={{width:'auto',minWidth:0,flex:'none'}} aria-label="Rule value" value={ruleForm.value} onChange={e=>setRuleForm({...ruleForm,value:e.target.value})}><option value="">choose…</option>{OPEN_STAGES.map(x=><option key={x} value={x}>{x}</option>)}</select>}
                        {['set_next_action','send_message'].includes(ruleForm.action) && <input className="search" style={{flex:1,minWidth:160}} aria-label="Rule value" placeholder={ruleForm.action==='send_message'?'Hi {first}, …':'e.g. Call within 1 hour'} value={ruleForm.value} onChange={e=>setRuleForm({...ruleForm,value:e.target.value})} />}
                        <button className="btn light" disabled={(ruleForm.action==='set_stage'&&!ruleForm.value)||(ruleForm.action==='set_next_action'&&ruleForm.value.trim().length<3)||(ruleForm.action==='send_message'&&ruleForm.value.trim().length<10)} onClick={addRule}>Add</button></div></div>
                    <div style={{marginTop:14}} id="wa-template"><b style={{fontSize:11}}>WhatsApp template (outside 24h)</b><small style={{display:'block',color:'#777',fontSize:10,margin:'4px 0'}}>Meta only allows free text within 24h of the lead's last message. Name a Meta-approved template ({'{{1}}'} = first name; its text must include the AI disclosure and STOP line). Without one, WhatsApp follow-ups stop and a person is asked to act.</small>
                      <div className="row" style={{gap:6}}><input className="search" aria-label="Template name" placeholder="template_name" style={{flex:1}} value={tplDraft.name} onChange={e=>setTplDraft({...tplDraft,name:e.target.value.trim()})} /><input className="search" aria-label="Template language" placeholder="en" style={{width:70,flex:'none'}} value={tplDraft.language} onChange={e=>setTplDraft({...tplDraft,language:e.target.value.trim()})} />
                        <button className="btn light" disabled={!tplDraft.name||!tplDraft.language} onClick={()=>saveLeadCfg({whatsappTemplate:tplDraft},'WhatsApp template saved.')}>Save</button>{leadCfg.settings.whatsappTemplate && <button className="textlink" onClick={()=>{ setTplDraft({name:'',language:'en'}); saveLeadCfg({whatsappTemplate:null},'WhatsApp template removed.'); }}>Remove</button>}</div>
                      {leadCfg.settings.whatsappTemplate && <small style={{fontSize:10}}>Using <b>{leadCfg.settings.whatsappTemplate.name}</b> ({leadCfg.settings.whatsappTemplate.language})</small>}</div>
                    <div style={{marginTop:14}} id="crm-sync"><b style={{fontSize:11}}>CRM sync (webhook)</b><small style={{display:'block',color:'#777',fontSize:10,margin:'4px 0'}}>Every new, changed or removed lead is sent to this https URL as JSON, signed with the secret below (X-Helm-Signature). Failed deliveries retry automatically.</small>
                      <div className="row" style={{gap:6}}><input className="search" aria-label="CRM webhook URL" placeholder={leadCfg.settings.crmWebhookUrl||'https://your-crm.example.com/helm-webhook'} style={{flex:1}} value={crmDraft} onChange={e=>setCrmDraft(e.target.value.trim())} />
                        <button className="btn light" disabled={!crmDraft} onClick={async()=>{ await saveLeadCfg({crmWebhookUrl:crmDraft},'CRM sync turned on.'); setCrmDraft(''); }}>Save</button>{leadCfg.settings.crmWebhookUrl && <button className="textlink" onClick={()=>saveLeadCfg({crmWebhookUrl:null},'CRM sync turned off.')}>Turn off</button>}</div>
                      {leadCfg.settings.crmWebhookUrl && <small style={{fontSize:10,display:'block',overflowWrap:'anywhere'}}>Syncing to <b>{leadCfg.settings.crmWebhookUrl}</b> · secret <code>{leadCfg.settings.crmWebhookSecret}</code></small>}
                      <div className="row" id="crm-provider" style={{gap:6,marginTop:6,alignItems:'center'}}><small style={{fontSize:10,color:'#777'}}>Native CRM</small><select className="search" aria-label="Native CRM" value={leadCfg.settings.crmProvider||''} onChange={e=>saveLeadCfg({crmProvider:e.target.value||null},e.target.value?`Leads will sync to ${e.target.selectedOptions[0].text}.`:'Native CRM sync turned off.')}><option value="">Off</option>{[['hubspot','HubSpot'],['salesforce','Salesforce'],['zoho','Zoho CRM']].map(([v,l])=><option key={v} value={v}>{l}{leadCfg.channels?.crm?.[v]==='configured'?'':' (key not added)'}</option>)}</select></div></div>
                    {leadCfg.channels && <div style={{marginTop:14}} id="lead-channels"><b style={{fontSize:11}}>Channels</b><div className="row" style={{flexWrap:'wrap',gap:6,justifyContent:'flex-start'}}>{[['Email',leadCfg.channels.email],['WhatsApp send',leadCfg.channels.whatsapp],['WhatsApp replies / STOP',leadCfg.channels.inboundWhatsapp],['Telegram send',leadCfg.channels.telegram],['Telegram replies / STOP',leadCfg.channels.inboundTelegram],['SMS',leadCfg.channels.sms],['Voice (click-to-call)',leadCfg.channels.voice],['Voice notes (speech-to-text)',leadCfg.channels.voiceNotes],['AI voice calls',leadCfg.channels.aiCalls],['AI-written replies',leadCfg.channels.aiReplies],['AI fallback model',leadCfg.channels.aiFallback],['Second AI provider',leadCfg.channels.aiFallbackProvider]].filter(([,v]:any)=>v!==undefined).map(([k,v]:any)=><span key={k} className={"pill "+(v==='not_configured'?'peach':'green')}>{k}: {v==='not_configured'?'not connected':v==='gmail_connector'?'via Gmail connector':v==='polling'||v==='webhook'?`connected (${v})`:'connected'}</span>)}</div>
                      {leadCfg.telegramLink && <small id="telegram-link" style={{display:'block',color:'#777',fontSize:10,marginTop:6,overflowWrap:'anywhere'}}>Public Telegram link (new leads): <a href={leadCfg.telegramLink} target="_blank" rel="noreferrer">{leadCfg.telegramLink}</a></small>}</div>}
                    <div style={{marginTop:14}}><b style={{fontSize:11}}>Recent lead messages</b>
                      {(leadCfg.recentSends||[]).slice(0,6).map((a:any)=>(<div className="row" key={a.id}><div><b style={{fontSize:11}}>{a.title}</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>{a.detail}</small></div><span className="pill">{a.send}</span></div>))}
                      {!(leadCfg.recentSends||[]).length && <div className="row"><span style={{fontSize:11,color:'#777'}}>No lead messages yet.</span></div>}</div>
                    <div className="actions" style={{marginTop:12}}><button className="btn light" onClick={async()=>{ try { const r=await api.post<any>('/v1/re/settings/run-follow-ups',{}); await loadLeadCfg(); await loadAll(); toast(`Follow-ups run: ${r.processed} lead${r.processed===1?'':'s'} due.`); } catch(e:any){ toast(e?.message||'Could not run follow-ups.'); } }}>Run due follow-ups now</button><button className="btn light" onClick={async()=>{ try { setLeadCfg(await api.post<any>('/v1/re/settings/reset',{})); toast('Lead automation reset to defaults.'); } catch(e:any){ toast(e?.message||'Could not reset.'); } }}>Reset to defaults</button></div>
                    <p style={{fontSize:10,color:'#888',lineHeight:1.7,marginTop:8}}>Follow-ups run automatically every minute: touches on days 1, 3, 7, 14, 30, 60 and 90, then the lead rests as dormant and is re-engaged after 90 days. Lead audit history is kept for a year.</p>
                  </>}
                </div>
                <Suspense fallback={null}><LiveAgentPanel cfg={leadCfg} save={saveLeadCfg} toast={toast} /></Suspense>
                <div className="panel" id="settings-center" style={{gridColumn:'1 / -1'}}><div className="panel-top"><h2 className="panel-title">Settings overview</h2><button className="textlink" onClick={()=>void loadOverview()}>Refresh</button></div>
                  {!overview && <div className="row"><span style={{fontSize:11,color:'#777'}}>Loading your current settings…</span></div>}
                  {overview && <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:12}}>{overview.groups.map((g:any)=>(<div key={g.id} style={{border:'1px solid #ece4ee',borderRadius:12,padding:'10px 12px'}}><b style={{fontSize:11}}>{g.title}</b>{g.items.map(([k,v]:any)=>(<div key={k} className="row" style={{padding:'6px 0',gap:8}}><small style={{fontSize:10,color:'#8a808d'}}>{k}</small><small style={{fontSize:10,textAlign:'right',wordBreak:'break-word'}}>{/^\d{4}-\d\d-\d\dT/.test(String(v))?`${fmtDate(v)} ${fmtTime(v)}`:String(v)}</small></div>))}</div>))}</div>}
                </div>
                <div className="panel" id="reset-retention" style={{gridColumn:'1 / -1'}}><div className="panel-top"><h2 className="panel-title">Reset & retention</h2><span className="pill green">Leads, deals, approvals and audit are never deleted</span></div>
                  <div className="row"><div><b style={{fontSize:11}}>Weekly performance reset</b><small style={{display:'block',color:'#999',fontSize:9,marginTop:4}}>Archives chats idle for 7+ days and clears read notifications older than 7 days, once a week. Off by default.{overview?.maintenance?.performanceReset?` Next: ${overview.maintenance.nextPerformanceResetAt?`${fmtDate(overview.maintenance.nextPerformanceResetAt)}`:'-'}.`:''}</small></div><button className="btn light" role="switch" aria-checked={!!overview?.maintenance?.performanceReset} onClick={()=>void togglePerf()}>{overview?.maintenance?.performanceReset?'On':'Off'}</button></div>
                  <div className="row" style={{flexWrap:'wrap',gap:8,justifyContent:'flex-start'}}><b style={{fontSize:11,marginRight:6}}>Reset to a fresh start:</b>{[['session','Chat sessions only'],['workspace','Workspace view'],['full','Full workspace']].map(([k,l])=>(<button key={k} className={'btn light'} aria-pressed={resetPrev?.scope===k} style={resetPrev?.scope===k?{outline:'2px solid #6e4a7e'}:undefined} onClick={()=>void previewReset(k)}>{l} · preview</button>))}</div>
                  {resetPrev && <div id="reset-preview" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:12,marginTop:8}}>
                    <div style={{border:'1px solid #f0d9cf',borderRadius:12,padding:'10px 12px'}}><b style={{fontSize:11}}>Will be reset</b>{resetPrev.reset.map((r:any)=>(<div key={r.what} className="row" style={{padding:'6px 0'}}><small style={{fontSize:10}}>{r.what}</small>{r.count!==undefined&&<b style={{fontSize:11}}>{r.count}</b>}</div>))}</div>
                    <div style={{border:'1px solid #d9e8df',borderRadius:12,padding:'10px 12px'}}><b style={{fontSize:11}}>Will be kept</b>{resetPrev.kept.map((r:any)=>(<div key={r.what} className="row" style={{padding:'6px 0'}}><small style={{fontSize:10}}>{r.what}</small>{r.count!==undefined&&<b style={{fontSize:11}}>{r.count}</b>}</div>))}</div>
                    <div className="row" style={{gridColumn:'1 / -1',gap:8,justifyContent:'flex-start'}}><label style={{fontSize:11}}>Type RESET to confirm <input aria-label="Type RESET to confirm" value={resetWord} onChange={(e)=>setResetWord(e.target.value)} style={{border:'1px solid #e3dbe4',borderRadius:10,padding:'6px 10px',fontSize:11,width:110}} /></label><button className="btn dark" disabled={resetWord!=='RESET'} onClick={()=>void doReset()}>Reset now</button><button className="textlink" onClick={()=>setResetPrev(null)}>Cancel</button></div>
                  </div>}
                </div>
                <div className="panel"><h2 className="panel-title">Workspace activity</h2>
                  {recentActivity.slice(0,4).map((a:any,idx:number)=>(<div className="row" key={a.id||idx}><span>{a.title||a.kind||'Activity'}</span><small>{fmtDate(a.createdAt||a.at)}</small></div>))}
                  {!recentActivity.length && <div className="row"><span style={{fontSize:11,color:'#777'}}>No recent activity yet.</span></div>}
                </div>
              </div>
            </section>}

          </main>
        </div>
        <div id="toast" className={"toast"+(toastMsg?' show':'')}>{toastMsg}</div>

                {page!=='aiworkspace' && <button className={"ai-fab"+(chatOpen?' open':'')} onClick={()=>setChatOpen(v=>!v)} aria-label={chatOpen?'Close AI assistant':'Open AI assistant'}>
          <span className="ai-fab-ico">{chatOpen ? '\u00d7' : '\u2726'}</span>
          {!chatOpen && <span className="ai-fab-tag">Ask AI</span>}
        </button>}
        {chatOpen && <div className="ai-dock" role="dialog" aria-label="AI assistant" style={{width:`min(${dockSize.w}px, calc(100vw - 24px))`, height:`min(${dockSize.h}px, calc(100vh - 120px))`}}>
          <div className="ai-dock-resize" title="Drag to resize" onMouseDown={dockResize} />
          <div className="ai-dock-head">
            <div className="ai-dock-id">
              <span className="ai-dock-avatar">{"\u2726"}</span>
              <div><b>HelmUI Assistant</b><small>{broker ? 'Briefings, decisions, execution' : 'Follow-ups, listings, next steps'}</small></div>
            </div>
            <div className="ai-dock-actions">
              {(['browser','desktop'] as const).map(mode=>(<button key={mode} className="ai-dock-mini ai-dock-mode" aria-pressed={store.computeMode===mode} onClick={()=>store.setComputeMode?.(mode)} title={`Run agent actions in ${mode==='browser'?'a browser':'the computer'} session`}>{mode==='browser'?'Browser':'Computer'}</button>))}
              <button className="ai-dock-mini" onClick={()=>go('aiworkspace')} title="Open full AI workspace">{"\u2197"}</button>
              <button className="ai-dock-mini" onClick={()=>setDockSize({w:560,h:760})} title="Reset size">{"\u2922"}</button>
              <button className="ai-dock-mini" onClick={()=>setChatOpen(false)} title="Close">{"\u00d7"}</button>
            </div>
          </div>
          <div className="ai-dock-body">
            <div className="ai-dock-msgs" ref={dockMsgs}>
              {!chatMsgs.length && <div className="ai-dock-msg ai">{broker ? 'Ready to help. Ask me to brief a major account, review a strategic decision, or summarise delegated execution.' : 'Ready to help. Ask me to draft a follow-up, prepare a viewing message, or suggest the next best action for a lead.'}</div>}
              {chatMsgs.map((m:any,i:number)=>(<div key={m.id||i}><div className={"ai-dock-msg "+(m.role==='user'?'me':'ai')}>{m.role!=='user' && String(m.text||'').trim() ? <AssistantMarkdown text={String(m.text)} /> : (String(m.text||'').trim() || (m.role==='assistant' && aiBusy ? 'Thinking\u2026' : ''))}</div>{(m.cards||[]).filter((c:any)=>c?.type==='ui' && (c.card?.kind==='workflow_run'||c.card?.kind==='table')).map((c:any,j:number)=><UiCardView key={c.card.runId||j} card={c.card} messageId={m.id} />)}</div>))}
              {aiBusy && <div className="ai-dock-msg ai">Thinking\u2026</div>}
            </div>
            <div className="ai-dock-suggest">
              {(broker ? ['Brief my major accounts','Review strategic decisions','Summarise delegated execution'] : ['Draft a lead follow-up','Prepare a viewing message','Next best action']).map((q)=>(<button key={q} onClick={()=>askAi(q)}>{q}</button>))}
            </div>
            <div className="ai-dock-compose">
              <textarea rows={3} placeholder="Ask for a briefing, follow-up, or decision..." value={aiQ} onChange={e=>setAiQ(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); askAi(); } }} />
              <button className="ai-dock-send" onClick={()=>askAi()} disabled={aiBusy || !String(aiQ||'').trim()}>{aiBusy ? '\u2026' : '\u2191'}</button>
            </div>
          </div>
        </div>}
      </div>
      <button className="fb-launch" onClick={()=>setFbOpen(true)} aria-label="Send feedback"><span aria-hidden="true">✎</span><span className="fb-launch-text"> Feedback</span></button>
      <FeedbackDialog open={fbOpen} onClose={()=>setFbOpen(false)} page={page} />
      {tourStep >= 0 && <GuideTour broker={broker} step={tourStep} setStep={setTourStep} go={(p)=>go(p as PageId)} onFeedback={()=>setFbOpen(true)} />}
    </div>
  );
}