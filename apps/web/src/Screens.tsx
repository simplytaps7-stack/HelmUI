// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, Check, CheckCheck, ChevronLeft, ChevronRight, Clock3, FileText, Folder, FolderOpen, Globe2, Inbox, Mail, Monitor, Pencil, Plus, Search, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useStore } from './store';
import { Btn, Card, CheckRow, Chip, Empty, ErrorNotice, Field, LinkRow, SectionHeading } from './ui';
import { cleanText, fmtDate, fmtTime, relativeDate, resultSummary, statusLabel } from './utils';
import type { CalendarEvent, Mail as MailType } from './types';
import { DESKTOP_URL, openDesktopWindow } from './DesktopConsole';
import { api } from './api';

function Avatar({ name, i=0 }: { name?: string; i?: number }) {
  const bg = ['var(--warm-soft)','var(--violet-soft)','var(--success-soft)','var(--accent-soft)'][i%4];
  const safe = String(name || 'Mail').trim() || 'Mail';
  const initials = safe.split(/\s+/).map(p=>p[0]).filter(Boolean).slice(0,2).join('').toUpperCase() || 'M';
  return <div className="avatar" style={{background:bg}}>{initials}</div>;
}

// Original Today dashboard (kept as in the source repo; navigating to "today" opens Chat).
export function TodayScreen() {
  const { workspace: w, navigate, open, ask } = useStore();
  const pending = w.actions.filter(a => a.status === 'awaiting_review');
  const unread = w.mail.filter(m => m.unread);
  const today = new Date().toISOString().slice(0,10);
  const events = w.events.filter(e => (e.allDay ? e.start.slice(0,10) : e.start.slice(0,10)) === today).sort((a,b)=>a.start.localeCompare(b.start));
  return <div className="stack">
    <div className="hero">
      <div style={{flex:1,display:'flex',flexDirection:'column',gap:15,zIndex:1}}>
        <div className="row" style={{gap:7}}><Sparkles size={13} color="var(--accent)"/><span className="label" style={{color:'var(--accent)'}}>A little clarity, every day</span></div>
        <h2>Your day, with a little<br/>more room to breathe.</h2>
        <p className="muted" style={{maxWidth:420,color:'var(--muted)'}}>{events.length ? `${events.length} things on your calendar` : 'Your calendar has room'}{unread.length ? `, ${unread.length} unread emails` : ''}.<br/>Lets make space for what matters.</p>
        <div><Btn primary icon={Sparkles} onClick={() => ask('Help me plan my day')}>Plan my day</Btn></div>
      </div>
      <div className="hero-art"><div className="hero-circle"/><div className="hero-ring"/><img src={`${import.meta.env.BASE_URL}capybara.png`} alt="" style={{width:94,height:94,position:'relative',objectFit:'contain'}} /><div className="float-card" style={{top:17,left:-19,transform:'rotate(-7deg)'}}><Check size={14} color="var(--success)"/>A lighter day</div><div className="float-card" style={{bottom:18,right:-8,transform:'rotate(5deg)'}}><CalendarDays size={17} color="var(--accent)"/>Everything, together</div></div>
    </div>
    <div className="stats">
      {[{label:'UNREAD EMAILS',value:unread.length,note:'A fresh look at your inbox',icon:Mail,section:'mail' as const,tint:'var(--accent-soft)'},{label:'ON THE CALENDAR',value:events.length,note:'Make room for your priorities',icon:CalendarDays,section:'calendar' as const,tint:'var(--success-soft)'},{label:'WAITING FOR YOU',value:pending.length,note:'Your review keeps things moving',icon:ShieldCheck,section:'activity' as const,tint:'var(--violet-soft)'}].map(item => <button key={item.label} className="card stat" onClick={()=>navigate(item.section)} style={{textAlign:'left'}}>
        <div className="between"><span className="label" style={{fontSize:9,letterSpacing:1}}>{item.label}</span><span className="link-icon" style={{width:31,height:31,borderRadius:10,background:item.tint}}><item.icon size={15}/></span></div>
        <div className="value">{String(item.value).padStart(2,'0')}</div><div className="small" style={{fontSize:10}}>{item.note}</div>
      </button>)}
    </div>
    <div className="two-col">
      <Card><SectionHeading title="On your calendar" action="Full calendar" onClick={()=>navigate('calendar')} />
        {events.length ? events.slice(0,3).map((e,i)=><AgendaRow key={e.id} event={e} i={i} />) : <Empty icon={CalendarDays} title="Some breathing room" detail="No events scheduled today." />}
        <button className="row" style={{gap:8,paddingTop:15,marginTop:9,borderTop:'1px solid var(--line)',background:'none',borderLeft:0,borderRight:0,borderBottom:0,width:'100%',color:'var(--muted)'}} onClick={()=>open({type:'event'})}><Plus size={15}/>Make time for something</button>
      </Card>
      <Card><SectionHeading title="From your inbox" action="Open mail" onClick={()=>navigate('mail')} />
        {w.mail.length ? w.mail.slice(0,3).map((m:any,i:number)=><button key={m.id} className="list-row" style={{width:'100%',textAlign:'left',background:'none',borderLeft:0,borderRight:0,borderBottom:0,cursor:'pointer'}} onClick={()=>open({type:'mail',mail:m})}><Avatar name={m.sender || m.from || 'Mail'} i={i}/><div style={{flex:1,minWidth:0}}><div className="between"><div style={{fontSize:12,fontWeight:600}}>{m.sender || m.from || 'Unknown sender'}</div><div className="small" style={{fontSize:10}}>{fmtTime(m.date)}</div></div><div style={{fontSize:12,lineHeight:'18px',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{cleanText(m.subject) || '(No subject)'}</div><div className="small" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{(cleanText(m.body) || cleanText(m.snippet) || 'No preview available.').replace(/\n/g,' ')}</div></div>{m.unread && <div style={{width:5,height:5,borderRadius:4,background:'#78abd0'}}/>}</button>) : <Empty icon={Inbox} title="Inbox is quiet" detail="Connect Google to bring your messages here." />}
      </Card>
    </div>
    <div className="two-col">
      <Card style={{background:'var(--surface-2)'}}><SectionHeading title="A hand with the little things" /><p className="muted" style={{marginBottom:15}}>Start with a thought. Well take it from there.</p>
        {['What needs my attention today?','Help me catch up on my inbox','Show my recent documents'].map(p => <button key={p} className="between" style={{width:'100%',padding:'13px 0',border:0,borderTop:'1px solid var(--line)',background:'none',textAlign:'left'}} onClick={()=>ask(p)}><span style={{fontSize:12}}>{p}</span><ArrowUpRight size={15} color="var(--muted)"/></button>)}
      </Card>
      <Card><SectionHeading title={pending.length ? 'Ready for your review' : 'Recent activity'} action="View all" onClick={()=>navigate('activity')} />
        {pending.length ? pending.slice(0,3).map(a => <LinkRow key={a.id} title={a.title} detail="Prepared - waiting for your approval" onClick={()=>open({type:'review',action:a})} icon={ShieldCheck} tint="var(--violet-soft)" />)
        : w.activity.slice(0,3).map(a => <div key={a.id} className="row" style={{gap:13,padding:'12px 0'}}><div className="link-icon" style={{width:32,height:32,background:'var(--success-soft)'}}><Check size={14}/></div><div style={{flex:1}}><div style={{fontSize:12}}>{a.title}</div><div className="small">{relativeDate(a.date)}</div></div></div>)}
        {!pending.length && !w.activity.length && <div className="muted">Your workspace is ready. Things you do here will appear in your activity.</div>}
      </Card>
    </div>
  </div>;
}

export function AgendaRow({ event: e, i=0 }: { event: CalendarEvent; i?: number }) {
  const { open } = useStore();
  return <button className="agenda-row" onClick={()=>open({type:'event', event:e})}><div className="agenda-time"><div style={{fontSize:11}}>{e.allDay ? 'All day' : fmtTime(e.start, e.timeZone)}</div>{!e.allDay && <div className="small" style={{fontSize:10}}>{fmtTime(e.end, e.timeZone)}</div>}</div><div className="agenda-bar" style={{background:['#bcdaeb','#c7d6ab','#d9cdea'][i%3]}}/><div style={{flex:1}}><div style={{fontSize:13,fontWeight:500}}>{e.title}</div><div className="small" style={{fontSize:11}}>{e.location || (e.attendees.length ? `${e.attendees.length} attendees` : 'Time for you')}</div></div><ChevronRight size={14} color="var(--muted)"/></button>;
}

export function MailScreen() {
  const { workspace: w, open, syncMail } = useStore();
  const [query, setQuery] = useState(''); const [tab, setTab] = useState<'all'|'unread'|'drafts'>('all');
  const [busy, setBusy] = useState(false);
  const textOf = (m:any) => cleanText(m.body) || cleanText(m.snippet);
  const items = w.mail.filter(m => (tab!=='unread' || m.unread) && `${m.sender||''} ${m.subject||''} ${textOf(m)}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="stack"><div className="between" style={{flexWrap:'wrap',gap:10}}><div className="search"><Search size={16} color="var(--muted)"/><input aria-label="Search mail" placeholder="Search your inbox" value={query} onChange={e=>setQuery(e.target.value)} /></div><div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn icon={ArrowUpRight} disabled={busy} onClick={async ()=>{ setBusy(true); try { await syncMail(); } finally { setBusy(false); } }}>{busy ? 'Syncing...' : 'Sync'}</Btn><Btn primary icon={Plus} onClick={()=>open({type:'email'})}>Compose</Btn></div></div>
    <Card><div className="pill-tabs"><Btn small primary={tab==='all'} onClick={()=>setTab('all')}>All messages</Btn><Btn small primary={tab==='unread'} onClick={()=>setTab('unread')}>Unread - {w.mail.filter(m=>m.unread).length}</Btn><Btn small primary={tab==='drafts'} onClick={()=>setTab('drafts')}>Drafts - {(w.drafts||[]).length}</Btn></div>
      {tab==='drafts' ? (()=>{ const q=query.toLowerCase(); const drafts=(w.drafts||[]).filter((d:any)=>`${(d.to||[]).join(' ')} ${d.subject||''} ${d.body||''}`.toLowerCase().includes(q)); return drafts.length ? drafts.map((d:any,i:number)=><button key={d.id} className="list-row" style={{width:'100%',textAlign:'left',background:'none',borderLeft:0,borderRight:0,borderBottom:0,cursor:'pointer',padding:'20px 0'}} onClick={()=>open({type:'email', draft:{ id:d.id, to:d.to||[], cc:d.cc||[], bcc:d.bcc||[], subject:d.subject||'', body:d.body||'', attachmentIds:d.attachmentIds||[], threadId:d.threadId||undefined }})}><Avatar name={(d.to&&d.to[0])||'Draft'} i={i}/><div style={{flex:1,minWidth:0}}><div className="between"><div style={{fontWeight:600}}>{d.subject || '(No subject)'}</div><div className="small">{d.updatedAt ? fmtDate(d.updatedAt) : ''}</div></div><div className="small">To: {(d.to||[]).join(', ') || 'No recipient yet'}</div><div className="muted" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{(d.body||'').replace(/\n/g,' ') || 'Empty draft'}</div></div></button>) : <Empty icon={Mail} title="A fresh page" detail="Messages you save as drafts will be here when youre ready." />; })()
      : items.length ? items.map((m:any,i:number)=><button key={m.id} className="list-row" style={{width:'100%',textAlign:'left',background:'none',borderLeft:0,borderRight:0,borderBottom:0,cursor:'pointer',padding:'20px 0'}} onClick={()=>open({type:'mail',mail:m})}><Avatar name={m.sender || m.from || 'Mail'} i={i}/><div style={{flex:1,minWidth:0}}><div className="between"><div style={{fontWeight:m.unread?600:400}}>{m.sender || m.from || 'Unknown sender'}</div><div className="small">{fmtDate(m.date)}</div></div><div style={{fontSize:13,fontWeight:500}}>{cleanText(m.subject) || '(No subject)'}</div><div className="muted" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{(cleanText(m.body) || cleanText(m.snippet) || 'No preview available.').replace(/\n/g,' ')}</div></div>{m.unread && <div style={{width:6,height:6,borderRadius:4,background:'#83b5d3'}}/>}</button>)
      : <Empty icon={Inbox} title={query ? 'No matching messages' : 'Nothing in your inbox'} detail={query ? 'Try a different name or subject.' : 'Connect Google in Apps to read your mail here.'} />}
    </Card></div>;
}

export function CalendarScreen() {
  const { workspace: w, open, syncCalendar } = useStore();
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [busy, setBusy] = useState(false);
  const anchor = new Date(`${date}T12:00:00`);
  const dates = Array.from({length:7},(_,i)=>{ const d=new Date(anchor); d.setDate(anchor.getDate()-anchor.getDay()+i); return d; });
  const events = w.events.filter(e => e.start.slice(0,10)===date).sort((a,b)=>a.start.localeCompare(b.start));
  return <div className="stack"><div className="between" style={{flexWrap:'wrap',gap:10}}><div className="row" style={{gap:8}}><div style={{fontSize:20,fontWeight:700}}>{anchor.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</div><Btn small onClick={()=>{const d=new Date(anchor); d.setDate(d.getDate()-7); setDate(d.toISOString().slice(0,10));}}><ChevronLeft size={16}/></Btn><Btn small onClick={()=>{const d=new Date(anchor); d.setDate(d.getDate()+7); setDate(d.toISOString().slice(0,10));}}><ChevronRight size={16}/></Btn></div><div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn icon={ArrowUpRight} disabled={busy} onClick={async ()=>{ setBusy(true); try { await syncCalendar(); } finally { setBusy(false); } }}>{busy ? 'Syncing...' : 'Sync'}</Btn><Btn primary icon={Plus} onClick={()=>open({type:'event'})}>New event</Btn></div></div>
    <Card style={{padding:12}}><div style={{display:'flex',gap:5}}>{dates.map(day=>{ const key=day.toISOString().slice(0,10); const active=key===date; return <button key={key} onClick={()=>setDate(key)} style={{flex:1,border:0,borderRadius:14,padding:'17px 0',background:active?'var(--accent-soft)':'transparent',display:'flex',flexDirection:'column',alignItems:'center',gap:9}}><span className="small">{day.toLocaleDateString('en-US',{weekday:'short'})}</span><span style={{fontSize:18,fontWeight:600,color:active?'var(--accent)':'var(--text)'}}>{day.getDate()}</span><span style={{width:4,height:4,borderRadius:4,background:w.events.some(e=>e.start.slice(0,10)===key)?'#8db6ca':'transparent'}}/></button>; })}</div></Card>
    <Card><div style={{fontSize:16,fontWeight:600,marginBottom:13}}>{fmtDate(`${date}T12:00:00`, { weekday:'long', month:'long', day:'numeric' })}</div>
      {events.length ? events.map((e,i)=><div key={e.id}><AgendaRow event={e} i={i} /><div className="small" style={{marginLeft:84,marginBottom:8}}>{e.timeZone}</div></div>) : <Empty icon={CalendarDays} title="A little open space" detail="Theres nothing on the calendar for this day.">{<Btn icon={Plus} onClick={()=>open({type:'event'})}>Add an event</Btn>}</Empty>}
    </Card></div>;
}


export function ComputerScreen() {
  const { workspace: w, createBrowser, open, navigate, computerTab: tab, setComputerTab: setTab, setDesktopMinimized } = useStore();
  const [url, setUrl] = useState(''); const [error, setError] = useState('');
  async function create() { try { const b = await createBrowser(url, 'browser'); setUrl(''); setError(''); open({ type:'browser', browser:b }); } catch(e:any){ setError(e.message||String(e)); } }
  return <div className="stack">
    <div className="row" style={{gap:8,flexWrap:'wrap'}}>{(['Browser','Desktop','Terminal','Files'] as const).map(t => <Btn key={t} small primary={tab===t} onClick={()=>setTab(t)}>{t}</Btn>)}</div>
    {tab === 'Desktop' && <Card><SectionHeading title="Live desktop" /><div className="row" style={{gap:12,alignItems:'center',flexWrap:'wrap'}}><div style={{flex:1,minWidth:220}}><div style={{fontWeight:600,fontSize:13}}>Live desktop runtime</div><div className="muted">Use the live KDE desktop here. Session history is available in Browser tab.</div><div className="small" style={{marginTop:6,wordBreak:'break-all'}}>{DESKTOP_URL}</div></div><div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn primary icon={Monitor} onClick={()=>{ setDesktopMinimized(false); open({ type: 'computer' }); }}>Take control</Btn><Btn icon={ArrowUpRight} onClick={()=>openDesktopWindow()}>Open window</Btn></div></div></Card>}
    {tab === 'Browser' && <>
      <Card style={{background:'var(--accent-soft)'}}><div className="row" style={{gap:12,marginBottom:12}}><Globe2 size={20} color="var(--accent)"/><div><div style={{fontWeight:600,fontSize:13}}>Browser sessions</div><div className="muted">Open and manage browser/desktop session history here.</div></div></div><div className="row" style={{gap:10}}><input className="input" aria-label="Website address" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com" onKeyDown={e=>{if(e.key==='Enter')create();}} style={{flex:1}}/><Btn primary icon={Plus} disabled={!url.trim()} onClick={create}>Open browser session</Btn></div><ErrorNotice error={error} /></Card>
      <Card><SectionHeading title="Session history" />{w.browsers.length ? w.browsers.map(b => <button key={b.id} onClick={()=>open({type:'browser',browser:b})} style={{width:'100%',textAlign:'left',padding:'14px 0',border:0,borderTop:'1px solid var(--line)',background:'none',display:'flex',gap:12,alignItems:'center'}}><div className="link-icon">{b.mode==='desktop' ? <Monitor size={20} color="var(--accent)"/> : <Globe2 size={20} color="var(--accent)"/>}</div><div style={{flex:1,minWidth:0}}><div style={{fontWeight:600,fontSize:13}}>{b.title || (b.mode==='desktop' ? 'Desktop session' : 'Browser session')}</div><div className="muted" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{b.url || b.mode}</div></div><Chip tint={b.status==='active'?'var(--success-soft)':'var(--bg)'}>{b.status}</Chip></button>) : <Empty icon={Globe2} title="No sessions yet" detail="Browser and desktop sessions will appear here." />}</Card>
    </>}
    {tab === 'Terminal' && <Card><SectionHeading title="Terminal" /><div className="muted" style={{fontSize:12}}>A Linux workspace is available in the full desktop runtime. In this web replica, terminal actions are represented as task results and activity.</div><div className="row" style={{gap:8,marginTop:12,flexWrap:'wrap'}}><Btn primary icon={Monitor} onClick={()=>open({ type: 'computer' })}>Open live desktop</Btn><Btn icon={ArrowUpRight} onClick={()=>openDesktopWindow()}>Open window</Btn></div></Card>}
    {tab === 'Files' && <Card><SectionHeading title="Files" action="Open Library" onClick={()=>navigate('files')} /><div className="small" style={{marginBottom:10}}>PDFs saved from mail, browser downloads, and your uploads.</div>{w.files.length ? w.files.map(f => <LinkRow key={f.id} icon={FileText} title={f.name} detail={`${f.pageCount} pages - PDF`} onClick={()=>open({type:'file',file:f})} />) : <Empty icon={FileText} title="No files yet" detail="Import a document from Library." />}</Card>}
  </div>;
}

export function FilesScreen() {
  const { workspace: w, open, importFile, deleteFile, moveFile, notify, refreshFiles } = useStore() as any;
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [folder, setFolder] = useState('All files');
  const [newFolder, setNewFolder] = useState('');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchRes, setSearchRes] = useState<any | null>(null);
  const [searchErr, setSearchErr] = useState('');
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [comparing, setComparing] = useState(false);
  const [compareRes, setCompareRes] = useState<any | null>(null);
  const [compareErr, setCompareErr] = useState('');
  const pollRef = useRef<any>(null);
  const refreshFilesRef = useRef(refreshFiles);
  refreshFilesRef.current = refreshFiles;
  const folders = useMemo(() => {
    const names = new Set<string>(['Unsorted']);
    (w.files || []).forEach((f: any) => names.add((f.folder || 'Unsorted').trim() || 'Unsorted'));
    return ['All files', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [w.files]);
  const visible = useMemo(() => (w.files || []).filter((f: any) => folder === 'All files' ? true : (f.folder || 'Unsorted') === folder), [w.files, folder]);
  const hasPending = useMemo(() => (w.files || []).some((f: any) => {
    const s = f?.processing?.status;
    return s === 'queued' || s === 'processing';
  }), [w.files]);
  useEffect(() => {
    if (!hasPending) return;
    let cancelled = false;
    let attempts = 0;
    const id = setInterval(() => {
      if (cancelled || attempts >= 20) { clearInterval(id); return; }
      attempts += 1;
      void refreshFilesRef.current().catch(() => {});
    }, 2000);
    void refreshFilesRef.current().catch(() => {});
    return () => { cancelled = true; clearInterval(id); };
  }, [hasPending]);
  const pick = async (targetFolder?: string) => {
    const dest = (targetFolder || (folder === 'All files' ? 'Unsorted' : folder) || 'Unsorted').trim() || 'Unsorted';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.txt,.md,.json,application/pdf,text/plain,text/markdown,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const allowedExt = new Set(['pdf', 'txt', 'md', 'json']);
      const allowedMime = new Set(['application/pdf', 'text/plain', 'text/markdown', 'application/json', 'application/x-json']);
      if (!allowedExt.has(ext) && !(file.type && allowedMime.has(file.type))) {
        setErr(`Unsupported file type${file.type ? `: ${file.type}` : ''}. Only digital PDF, TXT, MD, and JSON are supported.`);
        return;
      }
      const mimeType = file.type && allowedMime.has(file.type) ? file.type : (ext === 'pdf' ? 'application/pdf' : ext === 'md' ? 'text/markdown' : ext === 'json' ? 'application/json' : 'text/plain');
      setBusy(true); setUploading(true); setErr('');
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onerror = () => reject(new Error('Failed to read file'));
          r.onload = () => resolve(String(r.result || ''));
          r.readAsDataURL(file);
        });
        const contentBase64 = dataUrl.includes(',') ? dataUrl.split(',').pop() || '' : dataUrl;
        const res = await importFile({ name: file.name, mimeType, contentBase64, source: 'upload', folder: dest, metadata: { localName: file.name, folder: dest } });
        try { await refreshFilesRef.current(); } catch {}
        open({ type: 'file', file: res });
      } catch (e: any) {
        const msg = e?.message || String(e);
        setErr(msg);
        notify(`Upload failed: ${msg}`);
      } finally { setBusy(false); setUploading(false); }
    };
    input.click();
  };
  const createFolder = () => {
    const name = newFolder.trim();
    if (!name) return;
    setFolder(name);
    setNewFolder('');
  };
  const onDelete = async (f:any) => {
    if (!window.confirm(`Delete "${f.name}"? This cannot be undone.`)) return;
    try { await deleteFile(f.id); }
    catch (e:any) { setErr(e?.message || String(e)); notify('Failed to delete file.'); }
  };
  const onMove = async (f:any) => {
    const next = window.prompt('Move to folder', f.folder || 'Unsorted');
    if (next === null) return;
    const name = next.trim() || 'Unsorted';
    try { await moveFile(f.id, name); setFolder(name); }
    catch (e:any) { setErr(e?.message || String(e)); notify('Failed to move file.'); }
  };
  const runCompare = async () => {
    if (!leftId || !rightId || leftId === rightId) { setCompareErr('Select two different processed documents.'); return; }
    setComparing(true); setCompareErr('');
    try {
      const res = await api.post<any>('/v1/files/compare', { leftFileId: leftId, rightFileId: rightId, maxChanges: 20 });
      setCompareRes(res);
    } catch (e: any) { setCompareErr(e?.message || String(e)); setCompareRes(null); }
    finally { setComparing(false); }
  };
  const runSearch = async () => {
    const query = q.trim();
    if (!query) { setSearchRes(null); setSearchErr(''); return; }
    setSearching(true); setSearchErr('');
    try {
      const res = await api.get<any>(`/v1/files/search?q=${encodeURIComponent(query)}&limit=8`);
      setSearchRes(res);
    } catch (e:any) {
      setSearchErr(e?.message || String(e));
      setSearchRes(null);
    } finally { setSearching(false); }
  };
  const proc = (f: any) => f.processing || {};
  const det = (f: any) => f.detection || {};
  const biz = (f: any) => f.businessClassification || f?.metadata?.businessClassification || {};
  const businessLabel = (f: any) => {
    const b = biz(f);
    const raw = String(b?.label || '');
    const map: Record<string, string> = { invoice:'Invoice', bank_statement:'Bank statement', gst_return:'GST return', itr:'ITR', balance_sheet:'Balance sheet', ledger:'Ledger', audit_report:'Audit report', unknown:'Unknown' };
    return map[raw] || (raw ? raw : '');
  };
  const classifyLabel = (f: any) => {
    const c = f?.classification || det(f)?.classification || f?.documentType || det(f)?.documentType;
    const map: Record<string, string> = {
      digital_pdf: 'Digital PDF',
      scanned_pdf: 'Scanned PDF',
      mixed_pdf: 'Mixed PDF',
      docx: 'DOCX (detected only)',
      spreadsheet: 'Spreadsheet (detected only)',
      image: 'Image',
      text: 'Text',
      markdown: 'Markdown',
      json: 'JSON',
      unsupported: 'Unsupported',
    };
    return map[String(c || '')] || (c ? String(c) : 'Unknown');
  };
  const classifyNote = (f: any) => {
    const c = String(f?.classification || det(f)?.classification || '');
    if (c === 'docx' || c === 'spreadsheet') return 'Detected only; extraction not supported in this slice.';
    if (c === 'scanned_pdf') return 'Scanned PDF detected; OCR/extraction not supported in this slice.';
    if (c === 'image') return 'Image detected; OCR/extraction not supported.';
    if (c === 'mixed_pdf') return 'Mixed PDF detected; classification/extraction may be uncertain.';
    if (c === 'unsupported') return 'Unsupported file type.';
    const conf = String(det(f)?.confidence || '');
    if (conf === 'low') return 'Classification uncertain (low confidence).';
    return '';
  };
  const statusLabel = (p: any) => {
    const s = p?.status;
    if (s === 'queued') return 'Queued';
    if (s === 'processing') return 'Processing';
    if (s === 'succeeded') return 'Succeeded';
    if (s === 'failed') return 'Failed';
    if (s === 'unsupported') return 'Unsupported';
    return '';
  };
  const statusTint = (p: any) => {
    const s = p?.status;
    if (s === 'succeeded') return 'var(--success-soft)';
    if (s === 'failed') return 'var(--danger-soft)';
    if (s === 'unsupported') return '#f6f1df';
    if (s === 'processing' || s === 'queued') return 'var(--accent-soft)';
    return undefined;
  };
  const unsupportedReason = (p: any) => {
    const code = String(p?.reason || p?.error || '');
    if (code === 'scanned_pdf_not_supported_slice_2') return 'Scanned PDF — text extraction is unavailable because OCR is not enabled.';
    if (code === 'image_ocr_not_supported') return 'Image — text extraction is unavailable because OCR is not enabled.';
    if (code === 'unsupported_file_type') return 'This file type is not supported for text extraction in this slice.';
    return code || 'Processing is not supported for this file.';
  };
  return <div className="stack">
    <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
      <div className="muted" style={{ flex: 1, minWidth: 220 }}>Documents, with a little room to work.</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="New folder name" style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg)', minWidth: 180 }} />
        <Btn icon={Folder} onClick={createFolder}>Add folder</Btn>
        <Btn primary icon={Plus} disabled={busy || uploading} onClick={() => void pick()}>{busy || uploading ? 'Uploadingâ€¦' : 'Upload file'}</Btn>
      </div>
    </div>
    <div className="small muted">Supported for digital text extraction: digital PDF, TXT, MD, JSON. Scanned/mixed PDFs and images can be uploaded but processing is marked Unsupported until OCR/mixed extraction is enabled.</div>
    <ErrorNotice error={err} />
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      {folders.map((name) => <button key={name} className="chip" onClick={() => setFolder(name)} style={{ cursor: 'pointer', border: folder === name ? '1px solid var(--accent)' : '1px solid var(--line)', background: folder === name ? 'var(--accent-soft)' : 'var(--bg)', color: 'inherit' }}>{name === 'All files' ? <FolderOpen size={13} /> : <Folder size={13} />}<span style={{ marginLeft: 6 }}>{name}</span></button>)}
    </div>
    <div className="file-grid">{visible.map((f: any) => {
      const p = proc(f);
      const label = statusLabel(p);
      const cls = classifyLabel(f);
      const note = classifyNote(f);
      const conf = det(f)?.confidence;
      const bizLabel = businessLabel(f);
      const b = biz(f);
      const bizReason = b?.fallbackReason ? String(b.fallbackReason) : '';
      return <div key={f.id} className="card file-card" style={{ padding: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => open({ type: 'file', file: f })} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open({ type: 'file', file: f }); }}>
        <div className="file-preview"><div className="file-paper"><div className="row" style={{ gap: 5, marginBottom: 15 }}><FileText size={13} color="var(--accent)" /><span style={{ fontSize: 7, color: 'var(--accent)' }}>DOCUMENT</span></div><div className="file-lines"><span style={{ width: '100%', background: '#a4bed0' }} /><span style={{ width: '75%' }} /><span style={{ width: '90%' }} /><span style={{ width: '95%' }} /><span style={{ width: '60%' }} /></div></div><div style={{ position: 'absolute', bottom: 12, right: 14, display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}><Chip>{cls}</Chip>{label ? <Chip tint={statusTint(p)}>{label}</Chip> : null}</div></div>
        <div style={{ padding: 21 }}>
          <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</div>
          <div className="small">{p.pageCount || f.pageCount || 1} pages - {Math.max(1, Math.round((f.size || 0) / 1024))} KB</div>
          <div className="between" style={{ marginTop: 9, gap: 8, flexWrap: 'wrap' }}><Chip>{cls}</Chip>{conf ? <span className="small muted">confidence: {conf}</span> : <span />}<span className="small">{fmtDate(f.createdAt)}</span></div>
                              {bizLabel && <div className="small muted" style={{ marginTop: 8 }}><strong style={{color:'var(--fg)'}}>Business type (semantic):</strong> {bizLabel}{typeof b?.confidenceScore === 'number' ? ' (' + Number(b.confidenceScore).toFixed(3) + ')' : ''}{bizReason ? ' - ' + bizReason : ''}</div>}
          {note && <div className="small muted" style={{ marginTop: 8 }}>{note}</div>}
          {p.status === 'unsupported' && <div className="small" style={{ color: '#7a5b00', marginTop: 8 }}>Processing unsupported: {unsupportedReason(p)}</div>}
          {p.status === 'failed' && <div className="small" style={{ color: 'var(--danger)', marginTop: 8 }}>Processing failed: {p.error || 'unknown error'}</div>}
          {(p.status === 'queued' || p.status === 'processing') && <div className="small" style={{ color: 'var(--accent)', marginTop: 8 }}>{p.status === 'queued' ? 'Queued for digital processing...' : 'Processing document...'}</div>}
          <div className="between" style={{ marginTop: 10, gap: 8 }}>
            <span className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Folder size={12} />{f.folder || 'Unsorted'}</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="chip" title="Move to folder" onClick={(e) => { e.stopPropagation(); void onMove(f); }} style={{ cursor: 'pointer', border: '1px solid var(--line)', background: 'var(--bg)' }}><Pencil size={12} /></button>
              <button className="chip" title="Delete file" onClick={(e) => { e.stopPropagation(); void onDelete(f); }} style={{ cursor: 'pointer', border: '1px solid #f1d2d2', background: '#fff7f7', color: '#a33' }}><Trash2 size={12} /></button>
            </div>
          </div>
        </div>
      </div>;
    })}</div>
    {!visible.length && <Card><Empty icon={FileText} title={folder === 'All files' ? 'Your documents live here' : `No files in ${folder}`} detail="Upload a supported digital file (PDF/TXT/MD/JSON), move files into folders, or open a file to fill and save a copy." /></Card>}
    <Card><div className="section-title">Compare documents (basic)</div><div className="muted" style={{marginBottom:8}}>Deterministic line diff of two processed markdown derivatives (owner-scoped).</div>
      <div className="row" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}>
        <select className="input" aria-label="Left document" value={leftId} onChange={e=>setLeftId(e.target.value)} style={{minWidth:220}}><option value="">Left document</option>{(w.files||[]).map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <select className="input" aria-label="Right document" value={rightId} onChange={e=>setRightId(e.target.value)} style={{minWidth:220}}><option value="">Right document</option>{(w.files||[]).map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <Btn small disabled={comparing || !leftId || !rightId} onClick={()=>void runCompare()}>{comparing ? 'Comparing...' : 'Compare'}</Btn>
      </div>
      {compareErr ? <div className="small" style={{color:'var(--danger,#b42318)',marginTop:8}}>Compare error: {compareErr}</div> : null}
      {compareRes ? <div style={{marginTop:10}}><div className="small muted" style={{marginBottom:6}}>{compareRes.left?.filename} ↔ {compareRes.right?.filename} {compareRes.identical ? '(identical)' : '(different)'}</div>
        <div className="row" style={{gap:8,flexWrap:'wrap',marginBottom:8}}><Chip>same {compareRes.summary?.sameLines ?? 0}</Chip><Chip>added {compareRes.summary?.addedLines ?? 0}</Chip><Chip>removed {compareRes.summary?.removedLines ?? 0}</Chip></div>
        <div className="small muted" style={{marginBottom:6}}>Left hash: {String(compareRes.left?.sourceHash||'').slice(0,12)}… · Right hash: {String(compareRes.right?.sourceHash||'').slice(0,12)}…</div>
        <div className="stack" style={{gap:6}}>{(compareRes.changes||[]).length ? (compareRes.changes||[]).map((c:any,i:number)=>(<div key={i} className="small" style={{fontFamily:'monospace',whiteSpace:'pre-wrap',color:c.type==='add'?'#1a7f37':'#b42318'}}>{c.type==='add'?'+ ':'- '}{c.line}</div>)) : <div className="small muted">No line changes.</div>}</div>
        <div className="small muted" style={{marginTop:8}}>{compareRes.note}</div>
      </div> : null}
    </Card>
  </div>;
}

export function ActivityScreen() {
  const { workspace: w, agent, open } = useStore();
  const [filter, setFilter] = useState<'all'|'review'|'tasks'>('all');
  const [showAllActions, setShowAllActions] = useState(false);
  const [showAllTimeline, setShowAllTimeline] = useState(false);
  const pending = w.actions.filter(a => a.status==='awaiting_review');
  const actions = w.actions.filter(a => filter==='all' || a.status==='awaiting_review');
  const tasks = [...(agent.tasks || [])].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
  const activeTaskCount = tasks.filter(t => ['queued','running','waiting_approval','waiting_input','scheduled','paused'].includes(t.status)).length;
  const visibleActions = showAllActions ? actions : actions.slice(0, 6);
  const visibleTimeline = showAllTimeline ? (w.activity || []) : (w.activity || []).slice(0, 8);
  return <div className="stack" style={{gap:16}}>
    <div className="re-card section-card" style={{padding:'16px 18px'}}>
      <div className="between" style={{flexWrap:'wrap',gap:10}}>
        <div className="row" style={{flexWrap:'wrap',gap:8}}>
          <Btn small primary={filter==='all'} onClick={()=>setFilter('all')}>All activity</Btn>
          <Btn small primary={filter==='review'} onClick={()=>setFilter('review')}>Needs review · {pending.length}</Btn>
          <Btn small primary={filter==='tasks'} onClick={()=>setFilter('tasks')}>Tasks · {activeTaskCount}</Btn>
        </div>
        <Btn small primary icon={Plus} onClick={()=>open({type:'delegate'})}>Delegate task</Btn>
      </div>
    </div>
    {(filter==='all' || filter==='tasks') && <Card>
      <SectionHeading title="Tasks" action="Delegate task" onClick={()=>open({type:'delegate'})} />
      {tasks.length ? tasks.slice(0, filter==='tasks' ? 50 : 5).map(t => <button key={t.id} onClick={()=>open({type:'task',taskId:t.id})} style={{width:'100%',display:'flex',gap:12,padding:'12px 0',border:0,borderTop:'1px solid var(--line)',background:'none',alignItems:'center',textAlign:'left'}}>
        <div className="link-icon" style={{width:36,height:36,background:['succeeded'].includes(t.status)?'var(--success-soft)':['failed','cancelled'].includes(t.status)?'var(--danger-soft)':'var(--accent-soft)'}}><Clock3 size={16}/></div>
        <div style={{flex:1,minWidth:0}}><div style={{fontWeight:600,fontSize:13}}>{t.title}</div><div className="small" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{t.result || t.prompt}</div><div className="small" style={{fontSize:11}}>{fmtDate(t.updatedAt || t.createdAt)} · {fmtTime(t.updatedAt || t.createdAt)}</div></div>
        <Chip tint={['succeeded'].includes(t.status)?'var(--success-soft)':['failed','cancelled'].includes(t.status)?'var(--danger-soft)':['waiting_approval','waiting_input'].includes(t.status)?'var(--violet-soft)':'var(--accent-soft)'}>{statusLabel(t.status)}</Chip>
        <ChevronRight size={16} color="var(--muted)"/>
      </button>) : <Empty icon={Clock3} title="No tasks yet" detail="Delegate a task and it will appear here with its status and details." >{<Btn icon={Plus} onClick={()=>open({type:'delegate'})}>Delegate task</Btn>}</Empty>}
    </Card>}
    {(filter==='all' || filter==='review') && actions.length>0 && <Card><SectionHeading title="Your actions" action={actions.length > 6 ? (showAllActions ? 'Show less' : `Show all (${actions.length})`) : undefined} onClick={actions.length > 6 ? ()=>setShowAllActions(v=>!v) : undefined} />
      {visibleActions.map(a => <button key={a.id} onClick={()=>open({type:'review',action:a})} style={{width:'100%',display:'flex',gap:12,padding:'12px 0',border:0,borderTop:'1px solid var(--line)',background:'none',alignItems:'center',textAlign:'left'}}>
        <div className="link-icon" style={{width:36,height:36,background:a.status==='awaiting_review'?'var(--violet-soft)':a.status==='failed'?'var(--danger-soft)':'var(--success-soft)'}}>{a.status==='awaiting_review'?<ShieldCheck size={16}/>:<CheckCheck size={16}/>}</div>
        <div style={{flex:1,minWidth:0}}><div style={{fontWeight:600,fontSize:13}}>{a.title}</div><div className="small" style={{fontSize:11}}>{relativeDate(a.createdAt)}</div></div>
        <Chip tint={a.status==='failed'?'var(--danger-soft)':a.status==='awaiting_review'?'var(--violet-soft)':'var(--success-soft)'}>{statusLabel(a.status)}</Chip>
        <ChevronRight size={16} color="var(--muted)"/>
      </button>)}
    </Card>}
    {filter==='all' && <Card><SectionHeading title="Workspace timeline" action={(w.activity||[]).length > 8 ? (showAllTimeline ? 'Show less' : `Show all (${(w.activity||[]).length})`) : undefined} onClick={(w.activity||[]).length > 8 ? ()=>setShowAllTimeline(v=>!v) : undefined} />
      {visibleTimeline.length ? visibleTimeline.map((a,i)=><div key={a.id} className="row" style={{alignItems:'flex-start',gap:12,padding:'12px 0',borderTop:i?'1px solid var(--line)':'none'}}>
        <div className="link-icon" style={{width:32,height:32,background:'var(--surface-2)'}}><Clock3 size={15} color="var(--muted)"/></div>
        <div style={{flex:1,minWidth:0}}><div style={{fontSize:13,fontWeight:600}}>{a.title}</div><div className="small" style={{lineHeight:1.5,display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden'}}>{resultSummary(a.detail)}</div><div className="small" style={{fontSize:11,marginTop:2}}>{fmtDate(a.date)} · {fmtTime(a.date)}</div></div>
        <Chip>{statusLabel(a.status)}</Chip>
      </div>) : <Empty icon={Clock3} title="The beginning of something lighter" detail="Your actions and their results will be recorded here." />}
    </Card>}
    {filter==='review' && !actions.length && <Card><Empty icon={ShieldCheck} title="Youre all caught up" detail="When an email or calendar change needs your approval, it will appear here." /></Card>}
  </div>;
}






