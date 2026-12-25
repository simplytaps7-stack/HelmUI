// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, FileText, Paperclip, Plus, ShieldCheck, Sparkles, Square, X } from 'lucide-react';
import { useStore } from './store';
import { Btn, Card, CheckRow, Chip, ErrorNotice } from './ui';
import { AssistantMarkdown } from './markdown';
import { statusLabel } from './utils';
import { UiCardView } from './GenerativeCards';
import type { ChatCard, ChoicePanel, UiCard } from './types';
import { DesktopConsole, openDesktopWindow } from './DesktopConsole';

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
  const liveDesktop = desktop && (showDesktopLive || controlling) && new URLSearchParams(window.location.search).get('view') !== 'desktop';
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
            if (!controlling) await controlBrowser(b.id, 'take_control');
            openDesktopWindow();
            return;
          }
          if (!controlling) await controlBrowser(b.id, 'take_control');
          open({ type: 'browser', browser: { ...b, controlState: 'human', status: 'human_control' } as any });
        }}>{desktop ? (controlling ? 'Open desktop control' : 'Open desktop control') : (controlling ? 'Open control' : 'Take control')}</Btn>
        {desktop && <Btn small onClick={() => openDesktopWindow()}>Pop out</Btn>}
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
  const isCal = String(a.kind).startsWith('calendar.'); // other kinds (desktop command, workflow step) are not events
  const label = isMail ? 'Email draft' : isCal ? 'Calendar event' : a.kind === 'desktop.command' ? 'Desktop command' : 'Action';
  return (
    <div className="card review-card">
      <div className="between"><div className="row" style={{ gap: 8 }}><ShieldCheck size={16} color="var(--accent)" /><span className="strong">{label}</span></div><Chip tone={pending ? 'accent' : a.status === 'succeeded' ? 'success' : undefined}>{pending ? 'Needs approval' : a.status === 'succeeded' ? (isMail ? 'Sent' : isCal ? 'Added' : 'Done') : statusLabel(a.status)}</Chip></div>
      {isMail ? <div className="review-body"><div className="small">To {(d.to || []).join(', ')}</div><div className="strong">{d.subject}</div><div className="review-text">{d.body}</div></div>
        : !isCal ? <div className="review-body"><div className="strong">{a.title}</div>{d.command && <div className="review-text"><code>{String(d.command)}</code></div>}</div>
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
export default function ChatScreen({ embedded = false }: { embedded?: boolean }) {
  const { threads, threadId, setThreadId, sendMessage, addLocalChat, clearThreadMessages, newThread, workspace, agent, shellReady, shellError, authRequired, navigate, aiMode, aiLabel, aiBusy, stopReply, computeMode, setComputeMode, saveIdentity, uploadChatFile, createBrowser } = useStore() as any;
  const thread = threads.find((t: any) => t.id === threadId) || threads[0];
  const sessionTabs = (threads || []).filter((t: any) => !t.archived).slice(0, 8);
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
  const visible = thread.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && (m.text || m.cards?.length || m.role === 'user'));
  const lastMsg = thread.messages[thread.messages.length - 1];
  const realAi = aiMode === 'claude' || aiMode === 'openai';
  const thinking = (busy && !realAi) || (aiBusy && !!lastMsg && lastMsg.role === 'assistant' && !lastMsg.text && !lastMsg.cards?.length);

  // Newest message stays just above the composer: scroll the message list itself when it is its own scroll box
  // (AI workspace, desktop console); otherwise (chat in a normal page) bring the end into view.
  const logRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true); // follow new content only while the reader is at the bottom (scrolling up to read stops it)
  const scrolls = (el: HTMLElement) => getComputedStyle(el).overflowY !== 'visible';
  useEffect(() => { pinned.current = true; const el = logRef.current; if (el && scrolls(el)) el.scrollTop = el.scrollHeight; else endRef.current?.scrollIntoView({ block: 'end' }); }, [thread.messages.length, thinking, threadId]);
  useEffect(() => {
    const el = logRef.current; if (!el || typeof ResizeObserver === 'undefined') return;
    let lastTop = el.scrollTop;
    const onScroll = () => { // only a move up (the reader) unpins; content growing under an auto-scroll does not
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (atBottom) pinned.current = true; else if (el.scrollTop < lastTop - 2) pinned.current = false;
      lastTop = el.scrollTop;
    };
    const ro = new ResizeObserver(() => { if (pinned.current && scrolls(el)) el.scrollTop = el.scrollHeight; }); // late-growing messages and cards
    el.addEventListener('scroll', onScroll, { passive: true }); [...el.children].forEach((c) => ro.observe(c)); ro.observe(el);
    const mo = new MutationObserver(() => [...el.children].forEach((c) => ro.observe(c))); mo.observe(el, { childList: true });
    return () => { el.removeEventListener('scroll', onScroll); ro.disconnect(); mo.disconnect(); };
  }, []);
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
    const existing = (workspace.browsers || []).find((b: any) => b.threadId === threadId && b.mode === mode && b.status !== 'closed' && b.status !== 'error');
    if (existing) {
      const label = mode === 'browser' ? 'Browser' : 'Computer';
      addLocalChat(`/${mode}-session`, `${label} session active: ${existing.title || existing.url || existing.id}.`, [{ type: 'browser', browserId: existing.id }]);
      return;
    }
    try {
      const b = await createBrowser('https://www.google.com', mode);
      const label = mode === 'browser' ? 'Browser' : 'Computer';
      addLocalChat(`/${mode}-session`, `${label} session ready: ${b?.title || b?.url || b?.id || 'session'}.`, b?.id ? [{ type: 'browser', browserId: b.id }] : []);
    } catch (err: any) {
      setUploadError(err?.message || `Failed to start ${mode} session.`);
    }
  }

  async function onNewSession() {
    const n = (threads || []).filter((t: any) => !t.archived).length + 1;
    const name = `Session ${n}`;
    const id = await newThread({ name, select: true });
    if (id) setComputeMode(computeMode || 'browser', id);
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
    { label: 'Which notices are due this week?', run: () => send('Which tax notices are due this week, and what is still missing on each?') },
    { label: 'Draft a client document request', run: () => send('Draft an email to a client asking for the documents a tax notice needs.') },
    { label: 'Research a section with sources', run: () => send('Research the latest rules for a tax notice section and cite official sources.') },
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

  const showIntro = visible.length <= 2 && !draft;
  return (
    <div className="chat re-chat-page re-chat-redesign">
      <div className="re-chat-window">
        <div className="re-chat-head">
          <div className="re-chat-head-left">
            <div className="re-chat-brandmark">{"\u2726"}</div>
            <div>
              <div className="re-chat-top-title">Helm AI Assistant</div>
              <div className="re-chat-head-sub">{busy || aiBusy ? 'Working on it...' : 'Ready to help'} · approvals stay with you</div>
            </div>
          </div>
          <div className="re-chat-head-right">
            <span className="re-chat-pill-live">Connected</span>
          </div>
        </div>

        <div className="re-chat-toolbar">
          <div className="re-chat-sessions">
            {sessionTabs.map((t: any) => {
              const active = t.id === threadId;
              const label = t.name || (t.main ? 'Main chat' : 'Session');
              return <button key={t.id} type="button" className={`re-chat-session ${active ? 'active' : ''}`} onClick={() => setThreadId(t.id)} title={label}>{label}</button>;
            })}
            <button type="button" className="re-chat-session add" aria-label="New session" title="New session" onClick={() => { void onNewSession(); }}>+</button>
          </div>
          <div className="re-chat-modes">
            <span className="small">Mode</span>
            <button type="button" className={`re-chat-mode ${computeMode !== 'desktop' ? 'active' : ''}`} onClick={() => { setComputeMode('browser'); void startSession('browser'); }}>Browser</button>
            <button type="button" className={`re-chat-mode ${computeMode === 'desktop' ? 'active' : ''}`} onClick={() => { setComputeMode('desktop'); void startSession('desktop'); }}>Computer</button>
          </div>
        </div>

        <div ref={logRef} className="chat-log re-chat-log" aria-live="polite">
          {showIntro && (
            <div className="re-chat-empty">
              <div className="re-chat-empty-mark">{"\u2726"}</div>
              <div className="re-chat-empty-title">What can I help you with?</div>
              <div className="re-chat-empty-sub">Plan, research, draft, or take action. External side effects always ask for your approval.</div>
              <div className="re-chat-starters">
                {starters.map(s => <button key={s.label} className="re-chat-starter" onClick={s.run}>{s.label}</button>)}
              </div>
            </div>
          )}
          {visible.map((m) => (
            <div key={m.id} className={`msg-group ${m.role}`}>
              {m.role === 'assistant' && (m.text || m.cards?.length) && <div className="re-chat-msg-meta"><span className="re-chat-msg-dot" />Helm</div>}
              {(m.text || m.role === 'user') && <div className={`msg ${m.role}`}>{m.role === 'assistant' ? <AssistantMarkdown text={m.text} /> : m.text}</div>}
              {m.cards?.map((c, i) => <div key={i} className="msg-card"><CardView card={c} messageId={m.id} /></div>)}
            </div>
          ))}
          {thinking && <div className="msg-group assistant"><div className="re-chat-msg-meta"><span className="re-chat-msg-dot" />Helm</div><div className="msg assistant typing" aria-label="Helm is typing"><span /><span /><span /></div></div>}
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
            <div className="small" style={{ marginBottom: 8, color: 'var(--muted)' }}>Select an existing file or upload a new one.</div>
            <div style={{ maxHeight: 230, overflow: 'auto' }}>{workspace.files.length ? workspace.files.map((f: any) => <CheckRow key={f.id} label={f.name} checked={attachments.includes(f.id)} onChange={() => setAttachments((a) => a.includes(f.id) ? a.filter((x) => x !== f.id) : [...a, f.id])} />) : <div className="muted">No files yet. Upload a file to attach it to this chat.</div>}</div>
          </Card>}
          {uploadError && !picking && <ErrorNotice error={uploadError} />}
          <div className={`composer re-chat-composer ${focused ? 'focus' : ''}`} style={{ position: 'relative' }}>
            {showSlash && slashMatches.length > 0 && <div className="re-chat-slash">
              <div className="small" style={{ padding: '6px 8px', fontWeight: 600 }}>Commands</div>
              {slashMatches.map((c) => <button key={c.cmd} type="button" onMouseDown={(e) => { e.preventDefault(); setDraft(c.template || c.cmd); requestAnimationFrame(() => inputRef.current?.focus()); }} className="re-chat-slash-item">
                <span style={{ fontWeight: 600, fontSize: 13 }}>{c.cmd}</span>
                <span className="small" style={{ color: 'var(--muted)' }}>{c.hint}</span>
              </button>)}
            </div>}
            {attachments.length > 0 && <div className="row wrap" style={{ gap: 6, padding: '8px 8px 0' }}>{workspace.files.filter((f) => attachments.includes(f.id)).map((f) => <button key={f.id} className="chip accent" style={{ border: 0, padding: '7px 11px', fontSize: 12 }} onClick={() => setAttachments((ids) => ids.filter((id) => id !== f.id))}><FileText size={13} /><span className="truncate" style={{ maxWidth: 180 }}>{f.name}</span><X size={12} /></button>)}</div>}
            <div className="composer-row re-chat-composer-row">
              <button className="icon-btn" aria-label="Attach a document" title="Attach a document" onClick={() => setPicking(!picking)} style={{ background: picking ? 'var(--accent-soft)' : undefined }} disabled={uploading}><Plus size={22} /></button>
              <textarea ref={inputRef} rows={1} aria-label="Message Helm" value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder="Ask Helm anything..."
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
              <button className={`send-btn ${draft.trim() || aiBusy ? 'ready' : ''}`} aria-label={aiBusy ? 'Stop reply' : (uploading ? 'Uploading file' : 'Send message')} title={aiBusy ? 'Stop reply' : (uploading ? 'Wait for upload' : 'Send (Enter)')} disabled={(!draft.trim() && !aiBusy) || uploading} onClick={() => (aiBusy ? stopReply() : submit())}>{aiBusy ? <Square size={16} fill="currentColor" strokeWidth={0} /> : <span style={{fontSize:18,lineHeight:1}}>{"\u2191"}</span>}</button>
            </div>
          </div>
          <div className="re-chat-ai-line"><span>Helm can prepare actions; external side effects require your review.</span></div>
        </div>
      </div>
    </div>
  );
}
