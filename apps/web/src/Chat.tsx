// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Check, FileText, Paperclip, ShieldCheck, Sparkles, Square, SquarePen, X } from 'lucide-react';
import { useStore } from './store';
import { Btn, Card, CheckRow, Chip, ErrorNotice } from './ui';
import { AssistantMarkdown } from './markdown';
import { statusLabel } from './utils';
import { UiCardView } from './GenerativeCards';
import type { ChatCard, ChoicePanel, UiCard } from './types';
import { CHANNEL_NAME } from './BusinessScreens';
import { DesktopConsole, openDesktopWindow } from './DesktopConsole';

const inDesktopWindow = new URLSearchParams(window.location.search).get('view') === 'desktop';

/** Live step trail + sources under an assistant answer: what the AI is doing and what it used. */
function RunTrailView({ trail }: { trail: { steps: any[]; sources: any[] } }) {
  const { workspace, open } = useStore();
  const [showSources, setShowSources] = useState(false);
  if (!trail.steps.length && !trail.sources.length) return null;
  const icon = (st: string) => st === 'done' ? '✓' : st === 'failed' ? '✕' : '…';
  return (
    <div className="run-trail" aria-label="What the assistant did">
      {trail.steps.map((s) => (
        <div key={s.step} className={`run-step ${s.status}`}>
          <span className="run-step-icon" aria-hidden="true">{icon(s.status)}</span>
          <span>{s.summary || s.tool}</span>
          {s.ms != null && <span className="muted small">{s.ms < 1000 ? `${s.ms} ms` : `${(s.ms / 1000).toFixed(1)} s`}</span>}
          {s.error && <span className="small" style={{ color: 'var(--danger, #c0392b)' }}>{s.error}</span>}
        </div>
      ))}
      {trail.sources.length > 0 && (
        <div>
          <button type="button" className="run-sources-chip" aria-expanded={showSources} onClick={() => setShowSources(v => !v)}>Used {trail.sources.length} source{trail.sources.length === 1 ? '' : 's'}</button>
          {showSources && <ul className="run-sources">{trail.sources.map((src) => {
            const f = src.type === 'file' ? workspace.files.find((x) => x.id === src.id) : null;
            return <li key={`${src.type}:${src.id}`}><span className="muted small">{src.type}</span> {f ? <button type="button" className="link-btn" onClick={() => open({ type: 'file', file: f })}>{f.name}</button> : src.type === 'url' ? <a href={src.id} target="_blank" rel="noreferrer">{src.id}</a> : (src.label || src.id)}</li>;
          })}</ul>}
        </div>
      )}
    </div>
  );
}

function TaskCardInline({ taskId }: { taskId: string }) {
  const { agent, open } = useStore();
  const task = agent.tasks.find((t) => t.id === taskId);
  if (!task) return null;
  return (
    <Card style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="between"><div style={{ fontWeight: 600 }}>{task.title}</div><span className="chip">{statusLabel(task.status)}</span></div>
      <div className="muted">{task.result || task.prompt}</div>
      <Btn small onClick={() => open({ type: 'task', taskId })}>View task</Btn>
    </Card>
  );
}
function BrowserCardInline({ browserId }: { browserId: string }) {
  const { workspace, open, controlBrowser } = useStore();
  const [shot, setShot] = useState(0);
  const [live, setLive] = useState<'connecting' | 'live' | 'fallback'>('connecting');
  const [showDesktopLive, setShowDesktopLive] = useState(false);
  const [typeText, setTypeText] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const b = workspace.browsers.find((x) => x.id === browserId) || workspace.browsers[0];
  const desktop = !!b && b.mode === 'desktop';
  const controlling = !!b && (b.controlState === 'human' || b.status === 'human_control');
  const shotUrl = b ? (desktop
    ? `/v1/computer/sessions/${encodeURIComponent(b.id)}/screenshot?t=${shot}`
    : `/v1/browser/sessions/${encodeURIComponent(b.id)}/screenshot?t=${shot}`) : '';
  useEffect(() => {
    if (!b || b.status === 'closed' || b.mode === 'desktop') return;
    let es: EventSource | null = null;
    let closed = false;
    try {
      es = new EventSource(`/v1/browser/sessions/${encodeURIComponent(b.id)}/live`);
      es.addEventListener('frame', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(String(ev.data || '{}'));
          if (payload?.data && imgRef.current) {
            imgRef.current.src = `data:image/jpeg;base64,${payload.data}`;
            imgRef.current.style.opacity = '1';
            setLive((s) => (s === 'live' ? s : 'live'));
          }
        } catch {}
      });
      es.addEventListener('ready', () => { if (!closed) setLive((s) => (s === 'fallback' ? s : 'connecting')); });
      es.onerror = () => { if (closed) return; setLive('fallback'); try { es?.close(); } catch {} es = null; };
    } catch { setLive('fallback'); }
    return () => { closed = true; try { es?.close(); } catch {} };
  }, [b?.id, b?.status, b?.mode]);
  useEffect(() => {
    if (!b || b.status === 'closed') return;
    if (b.mode === 'desktop' && (showDesktopLive || b.controlState === 'human' || b.status === 'human_control')) return;
    if (b.mode !== 'desktop' && live !== 'fallback') return;
    const t = setInterval(() => setShot(s => s + 1), 3000);
    return () => clearInterval(t);
  }, [b?.id, b?.status, b?.mode, b?.controlState, showDesktopLive, live]);
  useEffect(() => {
    if (!imgRef.current) return;
    if (desktop || live === 'fallback' || !imgRef.current.src.startsWith('data:image/jpeg;base64,')) imgRef.current.src = shotUrl;
  }, [shotUrl, desktop, live]);
  if (!b) return null;
  // The desktop allows one live viewer: never embed a second one inside the desktop window, and never mount a hidden one.
  const liveDesktop = desktop && (showDesktopLive || controlling) && !inDesktopWindow;
  const viewSrc = shotUrl;
  async function sendBrowserInput(body: Record<string, unknown>) {
    if (!b || desktop) return;
    try {
      await fetch(`/v1/browser/sessions/${encodeURIComponent(b.id)}/input`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, actor: 'human' }),
      });
    } catch {}
  }
  function mapPoint(e: any) {
    const img = imgRef.current; if (!img) return null;
    const rect = img.getBoundingClientRect();
    const nw = img.naturalWidth || 1280; const nh = img.naturalHeight || 800;
    const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * nw);
    const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * nh);
    return { x, y };
  }
  return (
    <div className={`thread-card ${liveDesktop ? 'thread-card-desktop-live' : ''}`}>
      <div className="row" style={{justifyContent:'space-between'}}>
        <div className="row"><div className="link-icon" style={{ width: 36, height: 36, borderRadius: 9 }}><FileText size={18} /></div><div><div style={{ fontWeight: 600 }}>{desktop ? 'Computer session' : 'Browser session'}</div><div className="small">{b.title || b.url}</div></div></div>
        <span className="chip">{desktop ? b.status : (live === 'live' ? 'live' : b.status)}</span>
      </div>
      <div style={{ background:'#111', borderRadius: 10, overflow:'hidden', border:'1px solid var(--line)', position:'relative', maxWidth: 520 }}>
        {liveDesktop && <div style={{ width: '100%', aspectRatio: '16 / 9', minHeight: 220, maxHeight: 320, background: 'var(--bg)' }}><DesktopConsole minimal compact /></div>}
        <img ref={imgRef} src={viewSrc} alt={desktop ? 'Desktop preview' : 'Live browser preview'} style={{width:'100%', display: liveDesktop ? 'none' : 'block', minHeight:120, maxHeight:220, objectFit:'cover', background:'#111', cursor: controlling ? 'pointer' : 'default'}} draggable={false}
              onClick={async (e) => { if (desktop || !controlling) return; const p = mapPoint(e); if (p) await sendBrowserInput({ type: 'click', x: p.x, y: p.y }); }}
              onWheel={async (e) => { if (desktop || !controlling) return; await sendBrowserInput({ type: 'scroll', deltaY: Math.round(e.deltaY) }); }}
              onError={(e:any)=>{ if (live === 'fallback' || desktop) e.currentTarget.style.opacity='0.25'; }} />
        {!desktop && <div className="small" style={{position:'absolute', left:8, top:8, padding:'2px 8px', borderRadius:999, background:'rgba(0,0,0,.55)', color:'#fff'}}>{live === 'live' ? 'Live (CDP)' : live === 'connecting' ? 'Connecting live...' : 'Screenshot fallback'}</div>}
      </div>
      <div style={{ background:'var(--surface)', borderRadius: 12, padding: 12, color: 'var(--muted)' }}>
        <div className="small" style={{wordBreak:'break-all'}}>{b.url || 'about:blank'}</div>
        <div className="small" style={{marginTop:6}}>Mode: {desktop ? 'Computer session' : 'Browser preview'} · Control: {b.controlState || 'agent'}</div>
      </div>
      <div className="row" style={{gap:8, flexWrap:'wrap'}}>
        <Btn small primary onClick={async () => {
          if (desktop) {
            setShowDesktopLive(true);
            openDesktopWindow(); // before awaiting, or the browser blocks the popup
            if (!controlling) await controlBrowser(b.id, 'take_control');
            return;
          }
          if (!controlling) await controlBrowser(b.id, 'take_control');
          open({ type: 'browser', browser: { ...b, controlState: 'human', status: 'human_control' } as any });
        }}>{desktop ? 'Open desktop control' : (controlling ? 'Open control' : 'Take control')}</Btn>
        <Btn small onClick={async () => {
          if (desktop && controlling) setShowDesktopLive(false);
          await controlBrowser(b.id, controlling ? 'return_to_agent' : 'take_control');
        }}>{controlling ? 'Return to agent' : 'Give me control'}</Btn>
      </div>
      {!desktop && controlling && <div className="row" style={{gap:6, flexWrap:'wrap'}}>
        <input value={typeText} onChange={(e) => setTypeText(e.target.value)} placeholder="Type into browser..." style={{flex:1, minWidth:140, padding:'7px 9px', borderRadius:10, border:'1px solid var(--line)', background:'var(--surface)', color:'var(--text)', fontSize:12}}
          onKeyDown={async (e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const v = typeText; if (!v) return; setTypeText(''); await sendBrowserInput({ type: 'text', text: v }); await sendBrowserInput({ type: 'key', key: 'Enter' }); }
            if (e.key === 'Tab') { e.preventDefault(); await sendBrowserInput({ type: 'key', key: e.shiftKey ? 'Shift+Tab' : 'Tab' }); }
            if (e.key === 'Escape') { e.preventDefault(); await sendBrowserInput({ type: 'key', key: 'Escape' }); }
          }} />
        <Btn small onClick={async () => { const v = typeText; if (!v) return; setTypeText(''); await sendBrowserInput({ type: 'text', text: v }); }}>Type</Btn>
        <Btn small onClick={async () => { await sendBrowserInput({ type: 'key', key: 'Enter' }); }}>Enter</Btn>
      </div>}
    </div>
  );
}
function FileCardInline({ fileId }: { fileId: string }) {
  const { workspace, open } = useStore();
  const f = workspace.files.find((x) => x.id === fileId);
  if (!f) return null;
  return (
    <button className="card file-card" onClick={() => open({ type: 'file', file: f })}>
      <div className="file-preview"><div className="file-paper"><div className="row" style={{ gap: 5, marginBottom: 15 }}><FileText size={13} color="var(--accent)" /><span style={{ fontSize: 7, color: 'var(--accent)' }}>DOCUMENT</span></div><div className="file-lines"><span style={{ width: '100%', background: '#a4bed0' }} /><span style={{ width: '75%' }} /><span style={{ width: '90%' }} /><span style={{ width: '95%' }} /><span style={{ width: '60%' }} /></div></div></div>
      <div style={{ padding: 21 }}><div style={{ fontWeight: 600 }}>{f.name}</div><div className="small">{f.pageCount} pages - PDF</div></div>
    </button>
  );
}
function ArtifactCardInline({ artifactId }: { artifactId: string }) {
  const { agent } = useStore();
  const a = agent.artifacts.find((x) => x.id === artifactId);
  if (!a) return null;
  const highlights = Array.isArray((a.data as any).highlights) ? ((a.data as any).highlights as string[]) : [];
  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="between"><div style={{ fontWeight: 600 }}>{a.title}</div><span className="chip">{statusLabel(a.kind)}</span></div>
      <div className="muted">{a.summary}</div>
      {highlights.length > 0 && <ul style={{ margin: 0, paddingLeft: 18 }}>{highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>}
    </Card>
  );
}
function Choices({ panel, messageId }: { panel: ChoicePanel; messageId: string }) {
  const { chooseOption, threadId } = useStore();
  const disabled = !!panel.selectedId;
  return (
    <Card style={{ maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 13 }}>
      <div><div style={{ fontWeight: 600, fontSize: 16 }}>{panel.title}</div><div className="small">{panel.mode === 'sample' ? 'Sample - scripted decisions' : 'Live - model decisions'}</div>{panel.selectedId && <div className="small">Choice submitted</div>}</div>
      {panel.type === 'clarification' ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{panel.options.map((o) => <Btn key={o.id} small primary disabled={disabled} onClick={() => chooseOption(threadId, messageId, o.id)}>{o.label}</Btn>)}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {panel.options.map((o) => (
            <div key={o.id} style={{ background: 'var(--surface-2)', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 600 }}>{o.label}</div>
              {o.details.length > 0 && <div className="muted">{o.details.map((d) => ` ${d}`).join('\n')}</div>}
              {o.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: 'var(--accent)' }}>{s.title}</a>)}
              <Btn small primary disabled={disabled} onClick={() => chooseOption(threadId, messageId, o.id)}>Choose this option</Btn>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
function ReviewCardInline({ actionId }: { actionId: string }) {
  const { workspace, open, decideAction } = useStore();
  const a = workspace.actions.find((x) => x.id === actionId);
  if (!a) return null;
  const d = a.data as any;
  const pending = a.status === 'awaiting_review';
  const isMail = a.kind === 'email.send';
  const isCmd = (a.kind as string) === 'desktop.command';
  const isClick = (a.kind as string) === 'computer.click';
  const contact = ({ 'message.send': `${CHANNEL_NAME[d.channel]} message`, 'call.start': 'Phone call', 'crm.sync': 'CRM update' } as any)[a.kind];
  return (
    <div className="card review-card">
      <div className="between"><div className="row" style={{ gap: 8 }}><ShieldCheck size={16} color="var(--accent)" /><span className="strong">{contact || (isMail ? 'Email draft' : isCmd ? 'Desktop command' : isClick ? (d.mode === 'browser' ? 'Browser action' : 'Desktop action') : String(a.kind).startsWith('calendar.') ? 'Calendar event' : 'Action')}</span></div><Chip tone={pending ? 'accent' : a.status === 'succeeded' ? 'success' : undefined}>{pending ? 'Needs approval' : a.status === 'succeeded' ? (isMail ? 'Sent' : isClick ? 'Done' : 'Added') : statusLabel(a.status)}</Chip></div>
      {contact ? <div className="review-body"><div className="small">{a.kind === 'crm.sync' ? `Send to ${d.to}` : `To ${d.client} · ${d.to}`}</div><div className="review-text">{d.body || (a.kind === 'call.start' ? `Helm rings ${d.ring} first, then connects ${d.client}.` : [d.name, d.email, d.phone, d.service, d.budget].filter(Boolean).join(' · '))}</div></div>
        : isClick ? <div className="review-body"><div className="small">Final step: Helm presses this only after you approve</div><div className="review-text"><strong>{d.label}</strong></div></div>
        : isCmd ? <div className="review-body"><div className="small">{d.op === 'launch' ? 'Launch app' : 'Shell command'}: runs only after you approve</div><div className="review-text"><code>{d.command}</code></div></div>
        : isMail ? <div className="review-body"><div className="small">To {(d.to || []).join(', ')}</div><div className="strong">{d.subject}</div><div className="review-text">{d.body}</div></div>
        : <div className="review-body"><div className="strong">{d.title}</div><div className="small">{new Date(d.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} " {new Date(d.end).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}{d.location ? ` - ${d.location}` : ''}</div></div>}
      {a.result && <div className="small" style={{ color: 'var(--success)' }}>{a.result}</div>}
      {pending && <div className="row wrap"><Btn small primary icon={Check} onClick={() => decideAction(a.id, 'approve')}>Approve</Btn><Btn small ghost onClick={() => open({ type: 'review', action: a })}>Review</Btn><Btn small onClick={() => decideAction(a.id, 'deny')}>Decline</Btn></div>}
    </div>
  );
}
function CardView({ card, messageId }: { card: ChatCard; messageId: string }) {
  if (card.type === 'review') return <ReviewCardInline actionId={card.actionId} />;
  if (card.type === 'task') return <TaskCardInline taskId={card.taskId} />;
  if (card.type === 'browser') return <BrowserCardInline browserId={card.browserId} />;
  if (card.type === 'file') return <FileCardInline fileId={card.fileId} />;
  if (card.type === 'artifact') return <ArtifactCardInline artifactId={card.artifactId} />;
  if (card.type === 'choices') return <Choices panel={card.panel} messageId={messageId} />;
  if (card.type === 'ui') return <UiCardView card={card.card as UiCard} messageId={messageId} />;
  return null;
}
// `panel` is the slide-over version: same conversation and tools, without the page heading and side column.
export default function ChatScreen({ panel, onClose, onNew }: { panel?: boolean; onClose?: () => void; onNew?: () => void }) {
  const { runTrail, threads, threadId, setThreadId, createBrowser, sendMessage, addLocalChat, clearThreadMessages, newThread, workspace, agent, shellReady, shellError, authRequired, navigate, aiMode, aiLabel, aiBusy, stopReply, computeMode, setComputeMode, saveIdentity, uploadChatFile } = useStore() as any;
  const thread = threads.find((t) => t.id === threadId || (threadId === 'main' && t.main)) || threads[0];
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [picking, setPicking] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const visible = thread.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && (m.text || m.cards?.length || m.role === 'user' || runTrail[m.id]?.steps.length));
  const lastMsg = thread.messages[thread.messages.length - 1];
  const realAi = aiMode === 'claude' || aiMode === 'openai';
  const thinking = (busy && !realAi) || (aiBusy && !!lastMsg && lastMsg.role === 'assistant' && !lastMsg.text && !lastMsg.cards?.length);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [thread.messages.length, thinking, threadId]);
  useEffect(() => { const el = inputRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; }, [draft]);

  function clearDraft() { setDraft(''); setAttachments([]); setPicking(false); setUploadError(''); const el = inputRef.current; if (el) el.style.height = 'auto'; }

  async function onPickLocalFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const saved = await uploadChatFile(file);
      if (!saved?.id) throw new Error('Upload did not return a file id.');
      setAttachments((ids) => (ids.includes(saved.id) ? ids : [...ids, saved.id]));
      setPicking(true);
    } catch (err: any) {
      setUploadError(err?.message || 'File upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function startSession(mode: 'browser' | 'desktop') {
    setComputeMode(mode);
    const label = mode === 'browser' ? 'Browser' : 'Computer';
    const existing = (workspace.browsers || []).find((b: any) => (b.threadId === threadId || b.threadId === thread.id) && b.mode === mode && b.status !== 'closed' && b.status !== 'error');
    try {
      const b = existing || await createBrowser('https://www.google.com', mode);
      addLocalChat(`/${mode}`, `${label} session ready.`, b?.id ? [{ type: 'browser', browserId: b.id }] : []);
    } catch (err: any) { setUploadError(err?.message || `Could not start the ${label.toLowerCase()} session.`); }
  }

  function parseIdentityCommand(raw: string): { name?: string; avatar?: string } | null {
    const t = raw.trim();
    const nameCmd = t.match(/^\/name\s+(.+)$/i);
    if (nameCmd?.[1]) return { name: nameCmd[1].trim().slice(0, 120) };
    const avatarCmd = t.match(/^\/avatar\s+(.+)$/i);
    if (avatarCmd?.[1]) return { avatar: avatarCmd[1].trim() };
    const nameNl = t.match(/(?:change|set|update)\s+(?:your|the\s+agent'?s?|assistant'?s?)\s+name\s+(?:to\s+)?["']?([^"'\n]{1,120})["']?$/i)
      || t.match(/(?:call\s+yourself|your\s+name\s+is)\s+["']?([^"'\n]{1,120})["']?$/i);
    if (nameNl?.[1]) return { name: nameNl[1].trim().replace(/[.?!]+$/, '').slice(0, 120) };
    const avatarNl = t.match(/(?:change|set|update)\s+(?:your|the\s+agent'?s?|assistant'?s?)\s+(?:avatar|picture|photo|image)\s+(?:to\s+)?(.+)$/i);
    if (avatarNl?.[1]) {
      const v = avatarNl[1].trim();
      if (/^https?:\/\//i.test(v) || v.startsWith('data:image/')) return { avatar: v };
    }
    if (/^(?:my\s+)?(?:avatar|profile\s+picture|photo)\s*[:=]\s*(data:image\/\S+)$/i.test(t)) {
      const m = t.match(/(data:image\/\S+)$/i); if (m?.[1]) return { avatar: m[1] };
    }
    return null;
  }

  function runSlashCommand(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/')) return false;
    const cmd = trimmed.split(/\s+/)[0].toLowerCase();
    const identity = parseIdentityCommand(trimmed);
    if (identity?.name) {
      clearDraft();
      saveIdentity({ name: identity.name });
      addLocalChat(trimmed, `Okay — my name is now ${identity.name}.`);
      return true;
    }
    if (identity?.avatar) {
      clearDraft();
      saveIdentity({ avatar: identity.avatar });
      addLocalChat(trimmed, 'Avatar updated.');
      return true;
    }
    clearDraft();
    if (cmd === '/stop') {
      if (aiBusy || busy) { stopReply(); addLocalChat(trimmed, 'Stopping current reply...'); }
      else addLocalChat(trimmed, 'No active reply to stop.');
      return true;
    }
    if (cmd === '/help' || cmd === '/commands') {
      addLocalChat(trimmed, [
        'Available commands:',
        '• /new, /clear, /reset — start a new side chat (or clear main chat)',
        '• /stop — stop the current reply',
        '• /name <name> — change agent name',
        '• /avatar <url|data:image...> — change agent avatar',
        '• /help, /commands — show this help',
        '• /status — show chat/session status',
        '• /whoami, /id — show workspace/profile info',
        '',
        'Tip: regular messages (without /) go to Helm as normal.',
      ].join('\n'));
      return true;
    }
    if (cmd === '/new' || cmd === '/clear' || cmd === '/reset') {
      if (aiBusy || busy) { addLocalChat(trimmed, 'Stop the current reply before starting a new chat.'); return true; }
      if (cmd === '/new' && !thread.main) { void newThread(); return true; }
      void clearThreadMessages();
      return true;
    }
    if (cmd === '/status') {
      addLocalChat(trimmed, [
        `Agent: ${agent.identity?.name || 'Helm'}`,
        `Mode: ${aiLabel}`,
        `Shell ready: ${shellReady ? 'yes' : 'no'} · busy: ${(aiBusy || busy) ? 'yes' : 'no'} · auth required: ${authRequired ? 'yes' : 'no'}`,
        `Thread: ${thread.name || thread.id}${thread.main ? ' (main)' : ''}`,
        `Messages: ${visible.length}`,
        `Compute: ${computeMode}`,
        shellError ? `Shell error: ${shellError}` : undefined,
      ].filter(Boolean).join('\n'));
      return true;
    }
    if (cmd === '/whoami' || cmd === '/id') {
      const profile = workspace.profile || ({} as any);
      addLocalChat(trimmed, [
        `User: ${profile.name || 'local-user'}`,
        profile.email ? `Email: ${profile.email}` : undefined,
        `Workspace: ${workspace.name || 'Helm'}`,
        `Agent: ${agent.identity?.name || 'Helm'} (${agent.identity?.tone || 'warm'})`,
        agent.identity?.pov ? `POV: ${agent.identity.pov}` : undefined,
        `Thread: ${thread.id}`,
      ].filter(Boolean).join('\n'));
      return true;
    }
    return false;
  }

  function send(text: string) {
    const full = text.trim();
    if (!full) return;
    if (runSlashCommand(full)) return;
    const identity = parseIdentityCommand(full);
    if (identity?.name || identity?.avatar) {
      clearDraft();
      saveIdentity(identity);
      addLocalChat(full, identity.name ? `Okay — my name is now ${identity.name}.` : 'Avatar updated.');
      return;
    }
    const ids = [...attachments];
    clearDraft(); setBusy(true);
    sendMessage(full, ids);
    setTimeout(() => setBusy(false), 700);
  }
  function submit() { const text = draft.trim(); if (!text || busy || aiBusy || uploading) return; send(text); }

  const starters: { label: string; run: () => void }[] = [
    { label: 'Prepare a new client onboarding pack', run: () => send('Help me onboard a new client and prepare the onboarding pack.') },
    { label: 'Review invoices and payment follow-ups', run: () => send('Help me review outstanding invoices and prepare payment follow-ups.') },
    { label: 'Research a supplier or business topic', run: () => send('Research a supplier for my business.') },
    { label: 'Review pending approvals', run: () => send('Show pending approvals and what needs my review.') },
  ];

  const slashCommands = [
    { cmd: '/help', hint: 'Show commands' },
    { cmd: '/status', hint: 'Show status' },
    { cmd: '/whoami', hint: 'Show profile/agent info' },
    { cmd: '/name', hint: 'Change agent name', template: '/name ' },
    { cmd: '/avatar', hint: 'Set avatar URL or data image', template: '/avatar ' },
    { cmd: '/new', hint: 'New side chat' },
    { cmd: '/clear', hint: 'Clear current chat' },
    { cmd: '/reset', hint: 'Reset/clear chat' },
    { cmd: '/stop', hint: 'Stop current reply' },
  ];
  const slashQuery = draft.startsWith('/') ? draft.slice(1).toLowerCase() : null;
  const showSlash = slashQuery !== null && !draft.slice(1).includes(' ') && !aiBusy && !busy;
  const slashMatches = showSlash ? slashCommands.filter((c) => c.cmd.slice(1).startsWith(slashQuery || '')) : [];

  useEffect(() => { if (panel) inputRef.current?.focus(); }, [panel]);
  return (
    <div className={`chat re-chat-page ${panel ? 'in-panel' : ''}`}>
      {!panel && <div className="re-chat-pagehead">
        <div className="biz-eyebrow">Your AI assistant</div>
        <h1 className="re-chat-h1">What can I help move forward?</h1>
        <p className="re-chat-sub">Ask Helm to plan, research or take action. You stay in control of approvals.</p>
      </div>}
      <div className="re-chat-shell">
        <div className="re-card re-chat-main">
          <header className="re-chat-top">
            <span className="re-chat-brand"><Sparkles size={19} /></span>
            <div className="grow"><div className="re-chat-top-title">{agent.identity?.name || 'Helm'} AI Assistant</div><div className="small"><span className="dot" /> {realAi ? 'Ready to help' : 'Basic mode'} · Small Business workspace</div></div>
            {onNew && <button className="proto-iconbutton" aria-label="New conversation" title="New conversation" onClick={onNew}><SquarePen size={14} /></button>}
            {onClose && <button className="proto-iconbutton" aria-label="Close assistant" title="Close assistant" onClick={onClose}><X size={15} /></button>}
          </header>
          {/* The desktop window has no sidebar, so conversations and the Browser/Computer switch live here. */}
          {inDesktopWindow && <div className="re-chat-toolbar">
            <div className="re-chat-sessions" role="group" aria-label="Conversations">{threads.filter((t: any) => !t.archived).slice(0, 8).map((t: any) => <button key={t.id} className={`re-chat-session ${t.id === thread.id ? 'active' : ''}`} aria-pressed={t.id === thread.id} title={t.name || 'Chat'} onClick={() => setThreadId(t.id)}>{t.name || (t.main ? 'Main chat' : 'Chat')}</button>)}</div>
            <div className="re-chat-modes" role="group" aria-label="Where the assistant works"><button className={`re-chat-mode ${computeMode !== 'desktop' ? 'active' : ''}`} aria-pressed={computeMode !== 'desktop'} onClick={() => void startSession('browser')}>Browser</button><button className={`re-chat-mode ${computeMode === 'desktop' ? 'active' : ''}`} aria-pressed={computeMode === 'desktop'} onClick={() => void startSession('desktop')}>Computer</button></div>
          </div>}
          <div className="re-chat-context"><ShieldCheck size={15} /><span>Human approval is required before external actions.</span><b>Protected</b></div>
          <div className="chat-log re-chat-log" aria-live="polite">
            {!visible.length && !thinking && <div className="msg-group assistant"><div className="msg assistant"><p style={{ margin: 0 }}>Hi! I can help organize your business, prepare documents, research information and work across your connected apps.</p><p style={{ margin: '8px 0 0' }}><strong>What would you like to work on today?</strong></p></div></div>}
            {visible.map((m) => (
              <div key={m.id} className={`msg-group ${m.role}`}>
                {m.role === 'assistant' && runTrail[m.id] && <RunTrailView trail={runTrail[m.id]} />}
                {(m.text || m.role === 'user') && <div className={`msg ${m.role}`}>{m.role === 'assistant' ? <AssistantMarkdown text={m.text} /> : m.text}</div>}
                {m.cards?.map((c, i) => <div key={i} className="msg-card"><CardView card={c} messageId={m.id} /></div>)}
              </div>
            ))}
            {thinking && <div className="msg-group assistant"><div className="msg assistant typing" aria-label="Helm is typing"><span /><span /><span /></div></div>}
            <div ref={endRef} />
          </div>
          <div className="chat-dock re-chat-dock">
            {picking && <Card style={{ marginBottom: 10, padding: 15 }}>
              <div className="between" style={{ gap: 10, marginBottom: 8, alignItems: 'center' }}>
                <div className="strong">Add a document</div>
                <div className="row" style={{ gap: 8 }}>
                  <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={(e) => { void onPickLocalFile(e); }} />
                  <Btn small icon={Paperclip} onClick={() => fileInputRef.current?.click()} disabled={uploading || aiBusy || busy}>{uploading ? 'Uploading...' : 'Upload file'}</Btn>
                  <Btn small onClick={() => setPicking(false)}>Done</Btn>
                </div>
              </div>
              {uploadError && <ErrorNotice error={uploadError} />}
              <div className="small" style={{ marginBottom: 8, color: 'var(--muted)' }}>Select an existing file or upload a new one. Files upload with real bytes before sending.</div>
              <div style={{ maxHeight: 230, overflow: 'auto' }}>{workspace.files.length ? workspace.files.map((f: any) => <CheckRow key={f.id} label={f.name} checked={attachments.includes(f.id)} onChange={() => setAttachments((a) => a.includes(f.id) ? a.filter((x) => x !== f.id) : [...a, f.id])} />) : <div className="muted">No files yet. Upload a file to attach it to this chat.</div>}</div>
            </Card>}
            {uploadError && !picking && <ErrorNotice error={uploadError} />}
            {panel && !picking && <div className="re-chat-quick">{starters.map((s) => <button key={s.label} disabled={aiBusy || busy} onClick={s.run}>{s.label}</button>)}</div>}
            <div className={`composer ${focused ? 'focus' : ''}`} style={{ position: 'relative' }}>
              {showSlash && slashMatches.length > 0 && <div style={{ position: 'absolute', left: 10, right: 10, bottom: 'calc(100% + 8px)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, boxShadow: '0 8px 28px rgba(0,0,0,.08)', padding: 6, zIndex: 30, maxHeight: 260, overflowY: 'auto' }}>
                <div className="small" style={{ padding: '6px 8px', fontWeight: 600 }}>Commands</div>
                {slashMatches.map((c) => <button key={c.cmd} type="button" onMouseDown={(e) => { e.preventDefault(); setDraft(c.template || c.cmd); requestAnimationFrame(() => inputRef.current?.focus()); }} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', padding: '9px 10px', border: 0, borderRadius: 10, background: 'transparent', color: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{c.cmd}</span>
                  <span className="small" style={{ color: 'var(--muted)' }}>{c.hint}</span>
                </button>)}
              </div>}
              {attachments.length > 0 && <div className="row wrap" style={{ gap: 6, padding: 8 }}>{workspace.files.filter((f) => attachments.includes(f.id)).map((f) => <button key={f.id} className="chip accent" style={{ border: 0, padding: '7px 11px', fontSize: 12 }} onClick={() => setAttachments((ids) => ids.filter((id) => id !== f.id))}><FileText size={13} /><span className="truncate" style={{ maxWidth: 180 }}>{f.name}</span><X size={12} /></button>)}</div>}
              <div className="composer-row re-chat-composer-row">
                <button className="icon-btn" aria-label="Attach a document" title="Attach a document" onClick={() => setPicking(!picking)} style={{ background: picking ? 'var(--accent-soft)' : undefined }} disabled={uploading}><Paperclip size={17} /></button>
                <textarea ref={inputRef} rows={1} aria-label="Message Helm" value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder="Message your assistant…"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
                <button className={`send-btn ${draft.trim() || aiBusy ? 'ready' : ''}`} aria-label={aiBusy ? 'Stop reply' : (uploading ? 'Uploading file' : 'Send message')} title={aiBusy ? 'Stop reply' : (uploading ? 'Wait for upload' : 'Send (Enter)')} disabled={(!draft.trim() && !aiBusy) || uploading} onClick={() => (aiBusy ? stopReply() : submit())}>{aiBusy ? <Square size={16} fill="currentColor" strokeWidth={0} /> : <ArrowUp size={17} />}</button>
              </div>
            </div>
            <div className="ai-line re-chat-ai-line"><span>AI can make mistakes. External actions always wait for your review.</span></div>
          </div>
        </div>
        {!panel && <aside className="re-card re-chat-side">
          <h4>Suggested starting points</h4>
          {starters.map(s => <button key={s.label} className="re-chat-suggestion" disabled={aiBusy || busy} onClick={s.run}>{s.label}<ArrowUpRight size={13} /></button>)}
          <hr className="re-chat-hr" />
          <h4>Execution principles</h4>
          <p className="small" style={{color:'var(--muted)',lineHeight:1.7,margin:0}}>Tasks show their status, evidence and result. Actions that affect external services pass through an approval step.</p>
        </aside>}
      </div>
    </div>
  );
}