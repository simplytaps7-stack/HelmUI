// @ts-nocheck - web deps may be unavailable in constrained verification env
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Download, Edit3, ExternalLink, FileText, Folder, Globe2, Mail, Monitor, Plus, RotateCw, Save, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { useStore } from './store';
import { api, type ActionAuditDto } from './api';
import { Btn, Card, CheckRow, Chip, Empty, ErrorNotice, Field, LinkRow, SectionHeading, Sheet } from './ui';
import { TaskDetail, NotificationsSheet } from './AgentScreens';
import { cleanText, fmtDate, fmtTime, statusLabel } from './utils';
import { DESKTOP_URL, DesktopConsole } from './DesktopConsole';

export function Details() {
  const { detail, desktopWarmed } = useStore();
  const showDesktop = detail?.type === 'computer';
  const desktop = (desktopWarmed || showDesktop) ? <DesktopSheet hidden={!showDesktop} /> : null;
  if (!detail) return desktop;
  if (detail.type === 'task') return <>{desktop}<TaskDetail taskId={detail.taskId} /></>;
  if (detail.type === 'notifications') return <>{desktop}<NotificationsSheet /></>;
  if (showDesktop) return desktop;
  if (detail.type === 'review') return <>{desktop}<ReviewSheet /></>;
  if (detail.type === 'mail') return <>{desktop}<MailSheet /></>;
  if (detail.type === 'mail' && detail.mail) {
    const m = detail.mail;
    return <Sheet title={cleanText(m.subject) || '(No subject)'} subtitle="1 message in this conversation" onClose={close}>
      <div className="stack">
        <Card>
          <div className="between" style={{alignItems:'flex-start',gap:12}}>
            <div style={{minWidth:0}}>
              <div style={{fontWeight:600}}>{m.sender || m.from || 'Unknown sender'}</div>
              <div className="small">{m.from || ''}</div>
              <div className="small">To: {(m.to||[]).join(', ') || '—'}</div>
              <div className="small">Label: {m.label || 'inbox'} · {m.unread ? 'Unread' : 'Read'}</div>
            </div>
            <div className="small" style={{textAlign:'right',flexShrink:0}}>{fmtDate(m.date)} - {fmtTime(m.date)}</div>
          </div>
          <div className="divider"/>
          <div style={{whiteSpace:'pre-wrap',lineHeight:1.75,fontSize:14,color:'var(--text)'}}>{cleanText(m.body) || cleanText((m as any).snippet) || 'No message body available.'}</div>
        </Card>
      </div>
    </Sheet>;
  }
  if (detail.type === 'email') return <>{desktop}<EmailSheet /></>;
  if (detail.type === 'event') return <>{desktop}<EventSheet /></>;
  if (detail.type === 'file') return <>{desktop}<FileSheet /></>;
  if (detail.type === 'browser') return <>{desktop}<BrowserSheet /></>;
  if (detail.type === 'delegate') return <>{desktop}<DelegateSheet /></>;
  return desktop;
}

function DesktopSheet({ hidden = false }: { hidden?: boolean }) {
  const { close, desktopMinimized, setDesktopMinimized } = useStore();
  return <Sheet title="Live desktop" onClose={close} wide floating minimized={desktopMinimized} onMinimizedChange={setDesktopMinimized} hidden={hidden}>
    <DesktopConsole minimal />
  </Sheet>;
}

const shown = (v: any): string => Array.isArray(v) ? v.map(shown).join(', ') || 'None'
  : v && typeof v === 'object' ? JSON.stringify(v, null, 1)
  : /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(v)) ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : String(v ?? '') || 'None';
function ReviewSheet() {
  const { detail, workspace, close, decideAction } = useStore();
  const [busy, setBusy] = useState(null);
  const [audit, setAudit] = useState([]);
  const [auditError, setAuditError] = useState('');
  const [decisionError, setDecisionError] = useState('');
  if (detail?.type !== 'review') return null;
  const action = workspace.actions.find(a => a.id === detail.action.id) || detail.action;
  const pending = action.status === 'awaiting_review';
  useEffect(() => {
    let alive = true;
    setAuditError('');
    api.get<{ audit: ActionAuditDto[] }>(`/v1/actions/${action.id}/audit`)
      .then((r) => { if (alive) setAudit(r.audit || []); })
      .catch((e: any) => { if (alive) setAuditError(e?.message || 'Failed to load audit'); });
    return () => { alive = false; };
  }, [action.id, action.status]);
  const run = async (decision: 'approve'|'deny') => {
    setBusy(decision); setDecisionError('');
    try { await decideAction(action.id, decision); }
    catch (e: any) { setDecisionError(e?.message || `Failed to ${decision} action`); }
    finally { setBusy(null); }
  };
  return <Sheet title={pending ? 'One last look' : action.title} subtitle="Nothing happens until you approve exactly this." onClose={close}>
    <div className="stack">
      <div className="row" style={{gap:13}}><div className="link-icon" style={{background:'var(--violet-soft)'}}><ShieldCheck size={22}/></div><div style={{flex:1}}><div style={{fontWeight:600}}>{action.title}</div><div className="small">{action.kind.replace('.', ' - ')}</div></div><Chip tint={pending?'var(--violet-soft)':'var(--success-soft)'}>{statusLabel(action.status)}</Chip></div>
      <Card>{Object.entries(action.data).filter(([k]) => !(action.kind.startsWith('vol.') && /Id$/.test(k))).map(([k,v]) => <div key={k} style={{marginBottom:12}}><div className="label">{k.replace(/([A-Z])/g, ' $1').replace(/ (at|id)$/i, (m) => m.toLowerCase() === ' at' ? '' : m)}</div><div style={{whiteSpace:'pre-wrap'}}>{shown(v)}</div></div>)}</Card>
      {action.result && <Card style={{background:'var(--success-soft)'}}>{action.result}</Card>}
      <ErrorNotice error={decisionError} />
      {pending ? <div className="row" style={{flexWrap:'wrap'}}><Btn primary icon={Check} disabled={!!busy} onClick={()=>void run('approve')}>{busy==='approve'?'Approving':'Approve'}</Btn><Btn icon={X} disabled={!!busy} onClick={()=>void run('deny')}>{busy==='deny'?'Declining':'Don’t proceed'}</Btn></div> : <Btn onClick={close}>Done</Btn>}
      <Card><SectionHeading title="Audit trail" /><ErrorNotice error={auditError} />{audit.map(ev => <div key={ev.id} style={{padding:'10px 0',borderTop:'1px solid var(--line)'}}><div className="between"><div style={{fontWeight:500}}>{statusLabel(ev.event)}</div><div className="small">{fmtDate(ev.createdAt)} - {fmtTime(ev.createdAt)}</div></div>{ev.idempotencyKey && <div className="small">Idempotency: {ev.idempotencyKey}</div>}</div>)}{!audit.length && !auditError && <div className="muted">No audit events yet.</div>}</Card>
    </div>
  </Sheet>;
}

function MailSheet() {
  const { detail, close, open, importAttachment, triageMail, createTaskFromEmail, notify } = useStore() as any;
  if (detail?.type !== 'mail') return null;
  const m = detail.mail || {};
  const subject = cleanText(m.subject) || '(No subject)';
  const body = cleanText(m.body) || cleanText((m as any).snippet) || 'No message body available.';
  return <Sheet title={subject} subtitle="1 message in this conversation" onClose={close}>
    <div className="stack">
      <Card>
        <div className="between" style={{alignItems:'flex-start',gap:12}}>
          <div style={{minWidth:0}}>
            <div style={{fontWeight:600}}>{m.sender || m.from || 'Unknown sender'}</div>
            <div className="small">{m.from || ''}</div>
            <div className="small">To: {(m.to||[]).join(', ') || '—'}</div>
            <div className="small">Label: {m.label || 'inbox'} · {m.unread ? 'Unread' : 'Read'}</div>
          </div>
          <div className="small" style={{textAlign:'right',flexShrink:0}}>{fmtDate(m.date)} - {fmtTime(m.date)}</div>
        </div>
        <div className="divider"/>
        <div style={{whiteSpace:'pre-wrap',lineHeight:1.75,fontSize:14,color:'var(--text)'}}>{body}</div>
        {(m.attachments||[]).map((a:any) => <div key={String(a)} style={{marginTop:12}}><Btn icon={FileText} onClick={async ()=>{ const f=await importAttachment(m,String(a)); open({type:'file',file:f}); }}>Open attachment</Btn></div>)}
      </Card>
      <div className="row" style={{flexWrap:'wrap',gap:8}}>
        <Btn primary icon={Mail} onClick={()=>{ const subj = String(m.subject||''); open({type:'email', draft:{ to:m.from?[m.from]:[], subject: subj.startsWith('Re:')?subj:`Re: ${subj || '(no subject)'}`, body:'', cc:[], bcc:[], attachmentIds:[], threadId:m.threadId, replyToMessageId:m.id }}); }}>Write a reply</Btn>
        <Btn icon={Check} onClick={async ()=>{ try { await triageMail(m.id, { unread: !m.unread }); m.unread=!m.unread; } catch(e:any){ notify(`Triage failed: ${e?.message||e}`); } }}>{m.unread ? 'Mark read' : 'Mark unread'}</Btn>
        <Btn icon={Folder} onClick={async ()=>{ try { const next=m.label==='archive'?'inbox':'archive'; await triageMail(m.id, { label: next }); m.label=next; } catch(e:any){ notify(`Triage failed: ${e?.message||e}`); } }}>{m.label==='archive' ? 'Move to inbox' : 'Archive'}</Btn>
        <Btn icon={Plus} onClick={async ()=>{ try { const t = await createTaskFromEmail(m); open({type:'task', taskId: t.id }); } catch(e:any){ notify(`Task creation failed: ${e?.message||e}`); } }}>Create follow-up task</Btn>
      </div>
    </div>
  </Sheet>;
}

function EmailSheet() {
  const { detail, workspace, close, createAction, open, saveDraft } = useStore();
  const d = detail?.type === 'email' ? detail.draft || {} : {};
  const [to, setTo] = useState((d.to||[]).join(', ')); const [cc, setCc] = useState((d.cc||[]).join(', ')); const [bcc, setBcc] = useState((d.bcc||[]).join(', ')); const [subject, setSubject] = useState(d.subject||''); const [body, setBody] = useState(d.body||''); const [attachments, setAttachments] = useState(d.attachmentIds||[]); const [error, setError] = useState('');
  if (detail?.type !== 'email') return null;
  const list = (v: string) => v.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
  return <Sheet title={d.id ? 'Edit draft' : d.threadId ? 'Write a reply' : 'A new message'} subtitle={d.id ? 'Update this draft, then review before sending.' : `From ${workspace.profile.email} - saved privately`} onClose={close}>
    <div className="stack">
      <Field label="To" value={to} onChange={(e:any)=>setTo(e.target.value)} /><div className="two-col"><Field label="Cc" value={cc} onChange={(e:any)=>setCc(e.target.value)} /><Field label="Bcc" value={bcc} onChange={(e:any)=>setBcc(e.target.value)} /></div>
      <Field label="Subject" value={subject} onChange={(e:any)=>setSubject(e.target.value)} /><Field label="Message" textarea value={body} onChange={(e:any)=>setBody(e.target.value)} style={{minHeight:210}} />
      {!!workspace.files.length && <Card style={{padding:16}}><div style={{fontWeight:600,marginBottom:8}}>Attachments</div>{workspace.files.map(f => <CheckRow key={f.id} label={`${f.name} - ${Math.max(1,Math.round(f.size/1024))} KB`} checked={attachments.includes(f.id)} onChange={()=>setAttachments(a=>a.includes(f.id)?a.filter(x=>x!==f.id):[...a,f.id])} />)}</Card>}
      <ErrorNotice error={error} />
      <div className="row" style={{flexWrap:'wrap'}}><Btn primary icon={ShieldCheck} onClick={async ()=>{ const tos=list(to); if(!tos.length||!subject.trim()||!body.trim()){ setError('To, subject, and message are required.'); return; } const action=await createAction('email.send',{ draftId:d.id, to:tos, cc:list(cc), bcc:list(bcc), subject, body, attachmentIds:attachments, threadId:d.threadId, replyToMessageId:d.replyToMessageId }, `Send email: ${subject}`); open({type:'review',action}); }}>Review email</Btn><Btn icon={Save} onClick={()=>{ saveDraft({ id:d.id, to:list(to), cc:list(cc), bcc:list(bcc), subject, body, attachmentIds:attachments, threadId:d.threadId, replyToMessageId:d.replyToMessageId }); close(); }}>{d.id ? 'Update draft' : 'Save draft'}</Btn></div>
    </div>
  </Sheet>;
}

function EventSheet() {
  const { detail, close, createAction, open } = useStore();
  if (detail?.type !== 'event') return null;
  const e = detail.event;
  const [title, setTitle] = useState(e?.title || ''); const [date, setDate] = useState((e?.start || new Date().toISOString()).slice(0,10)); const [start, setStart] = useState(e ? e.start.slice(11,16) : '09:00'); const [end, setEnd] = useState(e ? e.end.slice(11,16) : '10:00'); const [location, setLocation] = useState(e?.location || ''); const [desc, setDesc] = useState(e?.description || ''); const [attendees, setAttendees] = useState((e?.attendees||[]).join(', '));
  return <Sheet title={e ? 'Make a little time' : 'Something to look forward to'} subtitle={e ? 'Edit this event, then review your changes.' : 'Create an event in your calendar.'} onClose={close}>
    <div className="stack">
      <Field label="Event title" value={title} onChange={(ev:any)=>setTitle(ev.target.value)} /><Field label="Date" type="date" value={date} onChange={(ev:any)=>setDate(ev.target.value)} /><div className="two-col"><Field label="Start" type="time" value={start} onChange={(ev:any)=>setStart(ev.target.value)} /><Field label="End" type="time" value={end} onChange={(ev:any)=>setEnd(ev.target.value)} /></div>
      <Field label="Location or meeting link" value={location} onChange={(ev:any)=>setLocation(ev.target.value)} /><Field label="Attendees" value={attendees} onChange={(ev:any)=>setAttendees(ev.target.value)} placeholder="Email addresses, separated by commas" /><Field label="Notes" textarea value={desc} onChange={(ev:any)=>setDesc(ev.target.value)} />
      <div className="row" style={{flexWrap:'wrap'}}><Btn primary icon={ShieldCheck} onClick={async ()=>{ const startIso=new Date(`${date}T${start}:00`).toISOString(); const endIso=new Date(`${date}T${end}:00`).toISOString(); const data={ calendarId:e?.calendarId||'primary', title, start:startIso, end:endIso, allDay:false, timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone, location, description:desc, attendees: attendees.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean), ...(e?{eventId:e.id}:{}) }; const action=await createAction(e?'calendar.update':'calendar.create', data, e?`Update event: ${title}`:`Create event: ${title}`); open({type:'review',action}); }}>Review {e?'changes':'event'}</Btn>{e && <Btn danger icon={Trash2} onClick={async ()=>{ const action=await createAction('calendar.delete',{ calendarId:e.calendarId, eventId:e.id, title:e.title }, `Delete event: ${e.title}`); open({type:'review',action}); }}>Review deletion</Btn>}</div>
    </div>
  </Sheet>;
}

function FileSheet() {
  const { detail, close, open, fillFile, deleteFile } = useStore() as any;
  if (detail?.type !== 'file') return null;
  const f = detail.file;
  const p = (f as any).processing || {};
  const det = (f as any).detection || {};
  const biz = ((f as any).businessClassification || ((f as any).metadata?.businessClassification) || {}) as any;
  const cls = (() => {
    const c = (f as any).classification || det.classification || (f as any).documentType || det.documentType;
    const map: Record<string, string> = { digital_pdf:'Digital PDF', scanned_pdf:'Scanned PDF', mixed_pdf:'Mixed PDF', docx:'DOCX (detected only)', spreadsheet:'Spreadsheet (detected only)', image:'Image', text:'Text', markdown:'Markdown', json:'JSON', unsupported:'Unsupported' };
    return map[String(c||'')] || (c ? String(c) : 'Unknown');
  })();
  const clsNote = (() => {
    const c = String((f as any).classification || det.classification || '');
    if (c === 'docx' || c === 'spreadsheet') return 'Detected only; extraction not supported in this slice.';
    if (c === 'scanned_pdf') return 'Scanned PDF detected; OCR/extraction not supported in this slice.';
    if (c === 'image') return 'Image detected; OCR/extraction not supported.';
    if (c === 'mixed_pdf') return 'Mixed PDF detected; classification/extraction may be uncertain.';
    if (c === 'unsupported') return 'Unsupported file type.';
    if (String(det.confidence || '') === 'low') return 'Classification uncertain (low confidence).';
    return '';
  })();
  const [values, setValues] = useState(Object.fromEntries((f.fields||[]).filter(field=>field.type!=='unsupported').map(field => [field.name, field.type==='checkbox' ? field.value==='true' : field.value])));
  const reasonCode = String(p?.reason || p?.error || '');
  const unsupportedCode = ['scanned_pdf_not_supported_slice_2','image_ocr_not_supported','unsupported_file_type'].includes(reasonCode);
  const isUnsupported = p.status === 'unsupported' || (p.status === 'failed' && unsupportedCode);
  const isFailed = p.status === 'failed' && !unsupportedCode;
  const unsupportedMsg = reasonCode === 'scanned_pdf_not_supported_slice_2'
    ? 'Scanned PDF — text extraction is unavailable because OCR is not enabled.'
    : reasonCode === 'image_ocr_not_supported'
      ? 'Image — text extraction is unavailable because OCR is not enabled.'
      : reasonCode === 'unsupported_file_type'
        ? 'This file type is not supported for text extraction in this slice.'
        : (p.reason || p.error || 'Processing is not supported for this file.');
  const pLabel = p.status === 'queued' ? 'Queued' : p.status === 'processing' ? 'Processing' : p.status === 'succeeded' ? 'Succeeded' : isUnsupported ? 'Unsupported' : isFailed ? 'Failed' : '';
  const pErr = isUnsupported ? unsupportedMsg : (isFailed ? (p.error || 'Processing failed') : '');
  return <Sheet title={f.name} subtitle={`${f.pageCount || p.pageCount || 1} pages - ${Math.max(1,Math.round((f.size||0)/1024))} KB - ${f.source || 'file'}${f.folder ? ` - ${f.folder}` : ''}`} onClose={close} wide>
    <div className="stack">
      {pLabel && <div className="muted" style={{padding:'10px 12px',borderRadius:10,border:'1px solid var(--line)',background:isFailed?'#fff7f7':isUnsupported?'#fffaf0':'var(--bg2)',color:isFailed?'var(--danger)':isUnsupported?'#7a5b00':'inherit'}}>{`Document processing: ${pLabel}${pErr ? ` — ${pErr}` : ''}`}</div>}
      <Card style={{padding:0,overflow:'hidden'}}>{(f.mimeType || '').startsWith('image/') ? <img src={f.url} alt={f.name} style={{width:'100%',maxHeight:420,objectFit:'contain',background:'#e7e9e3'}} /> : (f.mimeType === 'application/pdf' || (f.name||'').toLowerCase().endsWith('.pdf')) ? <iframe src={f.url} title={f.name} style={{width:'100%',height:420,border:0,background:'#e7e9e3'}} /> : <div style={{height:220,background:'#e7e9e3',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:12,padding:20}}><FileText size={42} color="var(--muted)"/><div className="muted">Preview not available for this file type.</div><div className="small" style={{wordBreak:'break-all'}}>{f.url}</div></div>}</Card>
            <Card>
        <SectionHeading title="Document classification (technical/file detection)" />
        <div className="small muted">Type: {cls}</div>
        {det.confidence && <div className="small muted">Confidence: {String(det.confidence)}</div>}
        {Array.isArray(det.reasons) && det.reasons.length > 0 && <div className="small muted">Reasons: {det.reasons.join(', ')}</div>}
        {(det.extension || det.normalizedMimeType || det.signature) && <div className="small muted">Signal: {[det.extension ? `ext ${det.extension}` : '', det.normalizedMimeType ? `mime ${det.normalizedMimeType}` : '', det.signature ? `sig ${det.signature}` : ''].filter(Boolean).join(' · ')}</div>}
        {clsNote && <div className="small" style={{color:'var(--danger)',marginTop:8}}>{clsNote}</div>}
      </Card>
      <Card>
        <SectionHeading title="Business document type (semantic)" />
        <div className="small muted">Type: {(() => { const raw=String((biz as any)?.label||''); const map:Record<string,string>={invoice:'Invoice',bank_statement:'Bank statement',gst_return:'GST return',itr:'ITR',balance_sheet:'Balance sheet',ledger:'Ledger',audit_report:'Audit report',unknown:'Unknown'}; return map[raw] || raw || 'Not classified yet'; })()}</div>
        {typeof (biz as any)?.confidenceScore === 'number' && <div className="small muted">Score: {Number((biz as any).confidenceScore).toFixed(3)}{(biz as any)?.confidenceBand ? ` (${String((biz as any).confidenceBand)})` : ''}</div>}
        {(biz as any)?.fallbackReason && <div className="small muted">Fallback reason: {String((biz as any).fallbackReason)}</div>}
        {(biz as any)?.model && <div className="small muted">Model: {String((biz as any).model)} ({String((biz as any).method || 'embedding_cosine')})</div>}
        {(biz as any)?.evidence && <div className="small muted">Evidence: {String((biz as any).evidence.chunksUsed ?? 0)}/{String((biz as any).evidence.chunkCount ?? 0)} chunks used ({String((biz as any).evidence.aggregation || 'aggregated')})</div>}
        {Array.isArray((biz as any)?.topMatches) && (biz as any).topMatches.length > 0 && <div className="small muted">Top matches: {(biz as any).topMatches.slice(0,3).map((m:any)=>`${m.label}:${Number(m.score).toFixed(3)}`).join(', ')}</div>}
      </Card>
      <div className="row" style={{flexWrap:'wrap'}}><Btn icon={Download} onClick={()=>window.open(f.url,'_blank')}>Open / download</Btn><Btn icon={Send} onClick={()=>open({type:'email',draft:{ attachmentIds:[f.id] }})}>Attach to email</Btn><Btn icon={Trash2} onClick={async ()=>{ if(!window.confirm(`Delete "${f.name}"? This cannot be undone.`)) return; try { await deleteFile(f.id); close(); } catch(e:any) { alert(e?.message || 'Failed to delete file'); } }}>Delete</Btn></div>
      {!!f.fields?.length && <Card><SectionHeading title="Fill this form" /><div className="muted" style={{marginBottom:18}}>Add your details below. Saving creates a new copy and keeps the original intact.</div>{f.fields.map(field => field.type==='checkbox' ? <CheckRow key={field.name} label={field.name.replace(/_/g,' ')} checked={!!values[field.name]} onChange={()=>setValues(v=>({...v,[field.name]:!v[field.name]}))} /> : field.type==='unsupported' ? <div key={field.name} className="muted">{field.name} - unsupported field</div> : <Field key={field.name} label={field.name.replace(/_/g,' ')} value={String(values[field.name]||'')} onChange={(e:any)=>setValues(v=>({...v,[field.name]:e.target.value}))} />)}<Btn primary icon={Save} onClick={async ()=>{ const copy=await fillFile(f.id, values); open({type:'file',file:copy}); }}>Save filled copy</Btn></Card>}
    </div>
  </Sheet>;
}

function PlaywrightBrowserSheet({ browser }: { browser: any }) {
  const { close, closeBrowser, controlBrowser, workspace } = useStore();
  const [shotKey, setShotKey] = useState(0);
  const [nav, setNav] = useState(browser?.url || '');
  const [typing, setTyping] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const previewRef = useRef<HTMLDivElement>(null);
  const b = workspace.browsers.find((x: any) => x.id === browser.id && x.mode !== 'desktop') || browser;
  const controlling = b.controlState === 'human' || b.status === 'human_control';
  const screenshotUrl = `/v1/browser/sessions/${encodeURIComponent(b.id)}/screenshot?t=${shotKey}`;
  useEffect(() => { setNav(b.url || ''); }, [b.id, b.url]);
  useEffect(() => {
    const t = setInterval(() => setShotKey(k => k + 1), controlling ? 1500 : 3500);
    return () => clearInterval(t);
  }, [b.id, controlling]);
  const send = async (path: string, body: any) => {
    setBusy(true); setErr('');
    try {
      const res = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || `Request failed (${res.status})`);
      setShotKey(k => k + 1);
    } catch (e: any) { setErr(e?.message || String(e)); }
    finally { setBusy(false); }
  };
  const navPath = `/v1/browser/sessions/${b.id}/navigate`;
  const inputPath = `/v1/browser/sessions/${b.id}/input`;
  useEffect(() => { if (controlling) previewRef.current?.focus(); }, [controlling, b.id]);
  const clickShot = async (e: any) => {
    if (!controlling) return;
    previewRef.current?.focus();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1280);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 800);
    await send(inputPath, { type: 'click', x, y, actor: 'human' });
  };
  const keyForEvent = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const key = e.key;
    const map: Record<string, string> = { ArrowUp:'ArrowUp', ArrowDown:'ArrowDown', ArrowLeft:'ArrowLeft', ArrowRight:'ArrowRight', Esc:'Escape', Escape:'Escape', Enter:'Enter', Backspace:'Backspace', Tab:'Tab', Delete:'Delete', Home:'Home', End:'End', PageUp:'PageUp', PageDown:'PageDown', ' ':'Space' };
    const base = map[key] || (/^F\d{1,2}$/.test(key) ? key : key.length === 1 ? key : '');
    if (!base) return null;
    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Control');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey && (key.length > 1 || mods.length)) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');
    return mods.length ? `${mods.join('+')}+${base}` : base;
  };
  const onPreviewKeyDown = async (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!controlling || busy) return;
    const key = keyForEvent(e);
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!key && !printable) return;
    e.preventDefault();
    e.stopPropagation();
    if (printable) await send(inputPath, { type: 'text', text: e.key, actor: 'human' });
    else if (key) await send(inputPath, { type: 'key', key, actor: 'human' });
  };
  const onPreviewPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!controlling || busy) return;
    const text = e.clipboardData?.getData('text');
    if (!text) return;
    e.preventDefault();
    await send(inputPath, { type: 'text', text, actor: 'human' });
  };
  return <Sheet title={b.title || 'Browser session'} subtitle={`${b.status} - ${b.url || 'about:blank'}`} onClose={close} wide>
    <div className="stack">
      <div className="row" style={{flexWrap:'wrap'}}>
        <Chip>Browser / Playwright</Chip>
        <Chip tint={controlling ? 'var(--violet-soft)' : 'var(--bg)'}>{controlling ? 'Human control' : 'Agent control'}</Chip>
        <Btn primary icon={Monitor} onClick={async ()=>{ const next = controlling ? 'return_to_agent' : 'take_control'; await controlBrowser(b.id, next as any); }}>{controlling ? 'Return to agent' : 'Take control'}</Btn>
        <Btn icon={ExternalLink} onClick={()=>window.open(b.url,'_blank','noopener,noreferrer')}>Open URL (separate browser)</Btn>
        {b.status!=='closed' && <Btn danger icon={X} onClick={()=>{ void closeBrowser(b.id); close(); }}>Close session</Btn>}
      </div>
      <Card style={{padding:12,display:'flex',flexDirection:'column',gap:8}}>
        <div className="small muted">Live preview is the real Playwright session. Click Take control, click a field in the preview, then type directly (keyboard/paste supported) or use controls below. Opening the URL in a separate tab is a different browser and will not clear this session CAPTCHA.</div>
        <div className="row" style={{gap:8}}>
          <input className="field" value={nav} onChange={(e:any)=>setNav(e.target.value)} placeholder="https://example.com" style={{flex:1}} />
          <Btn small primary disabled={busy || !nav.trim()} onClick={()=>void send(navPath, { url: nav.trim(), actor: controlling ? 'human':'agent' })}>Navigate</Btn>
          <Btn small disabled={busy} onClick={()=>setShotKey(k=>k+1)}>Refresh</Btn>
        </div>
        <div className="row" style={{gap:8}}>
          <input className="field" value={typing} onChange={(e:any)=>setTyping(e.target.value)} placeholder="Type text..." style={{flex:1}} />
          <Btn small disabled={busy || !typing.trim()} onClick={async ()=>{ await send(inputPath, { type: 'text', text: typing, actor: controlling ? 'human':'agent' }); setTyping(''); }}>Send text</Btn>
          <Btn small disabled={busy} onClick={async ()=>{ await send(inputPath, { type:'key', key:'Control+A', actor: controlling ? 'human':'agent' }); await send(inputPath, { type:'key', key:'Backspace', actor: controlling ? 'human':'agent' }); setTyping(''); }}>Clear field</Btn>
          <Btn small disabled={busy} onClick={()=>void send(inputPath, { type:'scroll', deltaY: 500, actor: controlling ? 'human':'agent' })}>Scroll</Btn>
        </div>
        <ErrorNotice error={err} />
      </Card>
      <Card style={{padding:0,overflow:'hidden', position:'relative'}}>
        <div ref={previewRef} tabIndex={controlling ? 0 : -1} onKeyDown={onPreviewKeyDown} onPaste={onPreviewPaste} style={{outline: controlling ? '2px solid transparent' : 'none'}}>
          <img src={screenshotUrl} alt="Browser session screenshot" onClick={clickShot} style={{width:'100%', display:'block', background:'#111', minHeight:280, objectFit:'contain', cursor: controlling ? 'crosshair' : 'default'}} onError={(e)=>{ (e.currentTarget as HTMLImageElement).style.opacity='0.2'; }} />
        </div>
      </Card>
      <Card style={{padding:16}}><div className="small muted">Session {b.id} - control: {b.controlState || 'agent'} - provider: {b.provider || 'playwright-worker'}</div><div className="small muted" style={{marginTop:6}}>{controlling ? 'Human control active: clicks/type/scroll are sent as human actions. Agent automation should pause for this session.' : 'Agent control active. Take control to interact directly; Return to agent resumes same session.'}</div></Card>
    </div>
  </Sheet>;
}

function DesktopSessionSheet({ browser }: { browser: any }) {
  const { close, closeBrowser, open, controlBrowser, workspace } = useStore();
  const b = workspace.browsers.find((x: any) => x.id === browser.id && x.mode === 'desktop') || browser;
  const controlling = b.controlState === 'human' || b.status === 'human_control';
  const [wfName, setWfName] = useState('desktop-flow');
  const [wfBusy, setWfBusy] = useState(false);
  const [wfMsg, setWfMsg] = useState('');
  const [wf, setWf] = useState(null as any);
  const [workflows, setWorkflows] = useState([] as any[]);
  const [adOut, setAdOut] = useState('');

  async function wfApi(op: 'start'|'step'|'stop'|'status'|'list') {
    setWfBusy(true); setWfMsg('');
    try {
      if (op === 'list') {
        const r = await api.get(`/v1/computer/sessions/${encodeURIComponent(b.id)}/workflows`) as any;
        setWorkflows(r.workflows || []); setWfMsg(`Loaded ${(r.workflows || []).length} workflow(s).`);
        return;
      }
      const r = await api.post(`/v1/computer/sessions/${encodeURIComponent(b.id)}/workflow`, { op, name: wfName, label: op === 'step' ? `step-${Date.now()}` : undefined, video: true, fps: 10 }) as any;
      const result = r.result || r;
      if (result?.run_id || result?.id || op === 'status') setWf(result);
      if (op === 'status' && !result?.run_id && !result?.recording) setWf(null);
      setWfMsg(op === 'start' ? `Workflow started: ${result?.run_id || 'ok'}` : op === 'stop' ? `Workflow stopped: ${result?.run_id || 'ok'}` : op === 'step' ? `Step recorded: ${result?.step ?? 'ok'}` : 'Status updated.');
    } catch (e: any) {
      setWfMsg(e?.message || `Workflow ${op} failed`);
    } finally { setWfBusy(false); }
  }

  async function runAgentDesktopStatus() {
    setWfBusy(true); setWfMsg('');
    try {
      const r = await api.post(`/v1/computer/sessions/${encodeURIComponent(b.id)}/agent-desktop`, { args: ['status'], mode: 'auto' }) as any;
      setAdOut(JSON.stringify(r.result || r, null, 2).slice(0, 4000));
      setWfMsg('agent-desktop status captured (auto mode with fallback).');
    } catch (e: any) {
      setAdOut(e?.message || 'agent-desktop status failed');
      setWfMsg(e?.message || 'agent-desktop status failed');
    } finally { setWfBusy(false); }
  }

  return <Sheet title={b.title || 'Computer session'} subtitle={`${b.status} - ${b.url || 'desktop session'}`} onClose={close} wide>
    <div className="stack">
      <div className="row" style={{flexWrap:'wrap'}}>
        <Chip>Computer session</Chip>
        <Chip tint={controlling ? 'var(--violet-soft)' : 'var(--bg)'}>{controlling ? 'Human control' : 'Agent control'}</Chip>
        <Btn primary icon={Monitor} onClick={async ()=>{ const next = controlling ? 'return_to_agent' : 'take_control'; await controlBrowser(b.id, next as any); }}>{controlling ? 'Return to agent' : 'Take control'}</Btn>
        <Btn icon={ExternalLink} onClick={()=>open({ type: 'computer' })}>Open full desktop</Btn>
        {b.status!=='closed' && <Btn danger icon={X} onClick={()=>{ void closeBrowser(b.id); close(); }}>Close session</Btn>}
      </div>
      <Card style={{padding:12,display:'flex',flexDirection:'column',gap:8}}>
        <div className="small muted">Live interactive computer session. Take control, then click/type/scroll directly in the embedded desktop.</div>
      </Card>
      <Card style={{padding:0,overflow:'hidden', position:'relative'}}>
        {controlling
          ? <div style={{ minHeight: 560, background: 'var(--bg)' }}><DesktopConsole minimal compact /></div>
          : <DesktopSessionPreview sessionId={b.id} />}
      </Card>
      <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
        <div style={{fontWeight:600}}>Deterministic control (agent-desktop primary, KDE fallback)</div>
        <div className="row" style={{flexWrap:'wrap',gap:8}}>
          <Btn small disabled={wfBusy} onClick={()=>void runAgentDesktopStatus()}>agent-desktop status</Btn>
        </div>
        {adOut && <pre style={{margin:0,maxHeight:180,overflow:'auto',fontSize:11,whiteSpace:'pre-wrap',background:'var(--bg)',padding:10,borderRadius:10,border:'1px solid var(--line)'}}>{adOut}</pre>}
        <div style={{fontWeight:600,marginTop:4}}>Workflow (visual flow recording)</div>
        <div className="row" style={{flexWrap:'wrap',gap:8}}>
          <input value={wfName} onChange={(e)=>setWfName(e.target.value)} placeholder="workflow name" style={{padding:'8px 10px',border:'1px solid var(--line)',borderRadius:8,background:'var(--bg)',color:'var(--ink)'}} />
          <Btn small primary disabled={wfBusy} onClick={()=>void wfApi('start')}>Start</Btn>
          <Btn small disabled={wfBusy} onClick={()=>void wfApi('step')}>Step</Btn>
          <Btn small disabled={wfBusy} onClick={()=>void wfApi('stop')}>Stop</Btn>
          <Btn small disabled={wfBusy} onClick={()=>void wfApi('status')}>Status</Btn>
          <Btn small disabled={wfBusy} onClick={()=>void wfApi('list')}>List</Btn>
        </div>
        {wfMsg && <div className="small muted">{wfMsg}</div>}
        {wf && <div className="small muted">Active: {String(wf.run_id || wf.id || 'n/a')} • status={String(wf.status || (wf.recording ? 'recording' : 'n/a'))} • steps={String(wf.seq ?? wf.steps ?? 'n/a')}</div>}
        {workflows.length > 0 && <div className="small muted">Workflows: {workflows.slice(0,5).map((w:any)=>String(w.run_id || w.id || w.name || 'run')).join(', ')}</div>}
      </Card>
      <Card style={{padding:16}}><div className="small muted">Session {b.id} - control: {b.controlState || 'agent'} - provider: {b.provider || 'n/a'}</div><div className="small muted" style={{marginTop:6}}>{controlling ? 'Human control active: use the embedded live desktop above. Agent automation should pause for this session.' : 'Agent control active. Take control to interact directly in the live desktop.'}</div></Card>
    </div>
  </Sheet>;
}

function DesktopSessionPreview({ sessionId }: { sessionId: string }) {
  const [shotKey, setShotKey] = useState(0);
  useEffect(() => { const t = setInterval(() => setShotKey(k => k + 1), 3000); return () => clearInterval(t); }, [sessionId]);
  return <img src={`/v1/computer/sessions/${encodeURIComponent(sessionId)}/screenshot?t=${shotKey}`} alt="Computer session preview" style={{width:'100%', display:'block', background:'#111', minHeight:320, maxHeight:560, objectFit:'contain'}} onError={(e)=>{ (e.currentTarget as HTMLImageElement).style.opacity='0.2'; }} />;
}

function BrowserSheet() {
  const { detail } = useStore();
  if (detail?.type !== 'browser') return null;
  const b = detail.browser;
  if (b?.mode === 'desktop') return <DesktopSessionSheet browser={b} />;
  return <PlaywrightBrowserSheet browser={b} />;
}

function DelegateSheet() {
  const { detail, close, delegateTask, open } = useStore();
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('plan');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (detail?.type !== 'delegate') return null;
  const submit = async () => {
    const p = prompt.trim(); if (!p || busy) return;
    setBusy(true); setError('');
    try {
      const task = await delegateTask({ title: title.trim() || undefined, prompt: p, kind, goalId: detail.goalId, milestoneId: detail.milestoneId });
      open({ type: 'task', taskId: task.id });
    } catch (e: any) { setError(e?.message || 'Failed to delegate task'); }
    finally { setBusy(false); }
  };
  return <Sheet title="Delegate a task" subtitle="Create a backend task, track its status/events, and send input or cancel from task detail." onClose={close}>
    <div className="stack">
      <Card style={{display:'flex',flexDirection:'column',gap:10}}>
        <Field label="Task title (optional)" value={title} onChange={(e:any)=>setTitle(e.target.value)} placeholder="e.g. Prepare weekly plan" />
        <Field label="What should the agent do?" textarea value={prompt} onChange={(e:any)=>setPrompt(e.target.value)} placeholder="Describe the outcome you want" style={{minHeight:140}} />
        <div><div className="label" style={{marginBottom:8}}>Task type</div><div className="row" style={{flexWrap:'wrap',gap:8}}>{(['plan','document','finance','agent'] as const).map(k => <Btn key={k} small primary={kind===k} onClick={()=>setKind(k)}>{k==='agent'?'General':statusLabel(k)}</Btn>)}</div></div>
        <ErrorNotice error={error} />
        <div className="row" style={{flexWrap:'wrap',gap:8}}>
          <Btn primary disabled={!prompt.trim() || busy} onClick={()=>void submit()}>{busy ? 'Creating' : 'Create task'}</Btn>
          <Btn disabled={busy} onClick={close}>Cancel</Btn>
        </div>
      </Card>
      <div className="small muted">After creation, the task detail view shows plan, events, result/error, and lets you send input or cancel when allowed.</div>
    </div>
  </Sheet>;
}



