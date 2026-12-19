// @ts-nocheck
import { useEffect, useId, useState } from 'react';

let activeDesktopFrame: string | null = null;
const desktopFrameListeners = new Set<() => void>();
const DESKTOP_CH = 'helm-desktop-primary-v1';
let desktopChannel: BroadcastChannel | null = null;
function getDesktopChannel() {
  if (desktopChannel || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return desktopChannel;
  desktopChannel = new BroadcastChannel(DESKTOP_CH);
  desktopChannel.onmessage = (ev: MessageEvent) => {
    const msg = ev?.data || {};
    if (msg.type === 'claim' && typeof msg.id === 'string') {
      if (activeDesktopFrame && activeDesktopFrame !== msg.id) {
        // another tab claimed; drop local iframe
        activeDesktopFrame = msg.id;
        for (const fn of Array.from(desktopFrameListeners)) fn();
      } else if (!activeDesktopFrame) {
        activeDesktopFrame = msg.id;
        for (const fn of Array.from(desktopFrameListeners)) fn();
      }
    } else if (msg.type === 'release' && msg.id === activeDesktopFrame) {
      activeDesktopFrame = null;
      for (const fn of Array.from(desktopFrameListeners)) fn();
    } else if (msg.type === 'who') {
      if (activeDesktopFrame && desktopChannel) desktopChannel.postMessage({ type: 'claim', id: activeDesktopFrame });
    }
  };
  return desktopChannel;
}
function claimDesktopFrame(id: string) {
  activeDesktopFrame = id;
  for (const fn of Array.from(desktopFrameListeners)) fn();
  try { getDesktopChannel()?.postMessage({ type: 'claim', id }); } catch {}
}
function releaseDesktopFrame(id: string) {
  if (activeDesktopFrame === id) {
    activeDesktopFrame = null;
    for (const fn of Array.from(desktopFrameListeners)) fn();
    try { getDesktopChannel()?.postMessage({ type: 'release', id }); } catch {}
  }
}
function subscribeDesktopFrame(fn: () => void) { desktopFrameListeners.add(fn); return () => { desktopFrameListeners.delete(fn); }; }
function getActiveDesktopFrame() { return activeDesktopFrame; }
import { Copy, ExternalLink, Globe2, Maximize2, Minimize2, Monitor, RefreshCw, X } from 'lucide-react';
import { api } from './api';
import { Btn } from './ui';
import ChatScreen from './Chat';
import { useStore } from './store';
import type { BrowserSessionDto } from './api';

export const DESKTOP_URL = (() => {
  const configured = ((import.meta.env.VITE_DESKTOP_URL as string | undefined) || '').replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const page = window.location;
    if (!configured) return `${page.origin}/desktop/`;
    try {
      const u = new URL(configured);
      const pageLocal = page.hostname === 'localhost' || page.hostname === '127.0.0.1';
      const targetLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      if (pageLocal && targetLocal && u.origin !== page.origin) return `${page.origin}/desktop/`;
    } catch { /* use configured */ }
    return configured;
  }
  return configured || 'http://localhost:3000';
})();

export function openDesktopWindow() {
  const url = new URL(window.location.href);
  url.search = '?view=desktop';
  url.hash = '';
  window.open(url.toString(), '_blank', 'noopener,noreferrer');
}

export function openBrowserWindow(sessionId?: string) {
  const url = new URL(window.location.href);
  const qs = new URLSearchParams();
  qs.set('view', 'browser');
  if (sessionId) qs.set('session', sessionId);
  url.search = `?${qs.toString()}`;
  url.hash = '';
  window.open(url.toString(), '_blank', 'noopener,noreferrer');
}

export function DesktopConsole({ compact = false, minimal = false }: { compact?: boolean; minimal?: boolean }) {
  const { newThread, setThreadId, threads } = useStore() as any;
  const id = useId();
  const [frameKey, setFrameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [computerThreadId, setComputerThreadId] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(getActiveDesktopFrame());

  useEffect(() => subscribeDesktopFrame(() => setOwner(getActiveDesktopFrame())), []);
  useEffect(() => {
    try { getDesktopChannel()?.postMessage({ type: 'who' }); } catch {}
    const t = setTimeout(() => { if (!getActiveDesktopFrame()) claimDesktopFrame(id); }, 250);
    return () => clearTimeout(t);
  }, [id]);
  useEffect(() => () => { releaseDesktopFrame(id); }, [id]);
  const active = owner === id;

  useEffect(() => {
    if (!fullscreen) return;
    const ensure = async () => {
      // Reuse an existing Computer thread to avoid creating duplicate side chats on each desktop open.
      const existing = (threads || []).find((t: any) => !t.archived && t.name === 'Computer');
      if (existing) { setComputerThreadId(existing.id); setThreadId(existing.id); return; }
      if (computerThreadId) { setThreadId(computerThreadId); return; }
      const id = await newThread({ name: 'Computer', select: false });
      if (!id) return;
      setComputerThreadId(id);
      setThreadId(id);
    };
    void ensure();
  }, [fullscreen]); // eslint-disable-line react-hooks/exhaustive-deps

  const openExternal = () => openDesktopWindow();
  const copyUrl = async () => {
    try {
      await navigator.clipboard?.writeText(DESKTOP_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };
  const reload = () => { setLoaded(false); setFrameKey((k) => k + 1); };

  return <div className={`desktop-console ${fullscreen ? 'fullscreen' : ''} ${compact ? 'compact' : ''} ${minimal ? 'minimal' : ''}`}>
    {!minimal && <div className="desktop-console-head">
      <div className="row" style={{ gap: 10, minWidth: 0 }}>
        <div className="link-icon" style={{ width: 34, height: 34, background: 'var(--accent-soft)' }}><Monitor size={18} color="var(--accent)" /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>Live desktop</div>
          <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{DESKTOP_URL}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <Btn small icon={RefreshCw} onClick={reload}>Refresh</Btn>
        <Btn small icon={Copy} onClick={() => void copyUrl()}>{copied ? 'Copied' : 'Copy URL'}</Btn>
        <Btn small icon={fullscreen ? Minimize2 : Maximize2} onClick={() => setFullscreen((v) => !v)}>{fullscreen ? 'Exit full' : 'Fullscreen'}</Btn>
        <Btn small primary icon={ExternalLink} onClick={openExternal}>Open window</Btn>
      </div>
    </div>}
    <div className={`desktop-console-main ${fullscreen ? 'with-chat chat-right' : ''}`}>
      <div className="desktop-console-pane">
        <div className="desktop-console-body">
          {!active ? <div className="desktop-console-loading" role="status">
            <Monitor size={28} color="var(--muted)" />
            <div style={{ fontWeight: 600 }}>{owner ? 'Desktop active in another window' : 'Live desktop paused'}</div>
            <div className="muted">Only one live desktop connection is kept open to avoid "Connection Terminated: a new primary client connected". Open the desktop only in one window, or click below to make this window primary.</div>
            <Btn small primary icon={Monitor} onClick={() => claimDesktopFrame(id)}>Use desktop here</Btn>
          </div> : <>
          {!loaded && <div className="desktop-console-loading" role="status">
            <Monitor size={28} color="var(--muted)" />
            <div style={{ fontWeight: 600 }}>Connecting to live desktop</div>
            <div className="muted">If it doesn&apos;t load, the desktop container may be stopped or embedding may be blocked.</div>
          </div>}
          <iframe
            key={frameKey}
            title="Helm live desktop"
            src={DESKTOP_URL}
            className="desktop-console-frame"
            allow="clipboard-read; clipboard-write; fullscreen"
            onLoad={() => setLoaded(true)}
          />
          </>}
        </div>
        {!minimal && <div className="desktop-console-foot">
          <div className="small muted">Interactive KDE desktop (Selkies). If keyboard/mouse capture feels limited in the popup, use Open window.</div>
        </div>}
      </div>
      {fullscreen && <div className="desktop-console-chat" aria-label="Chat">
        <div className="desktop-console-chat-inner">{computerThreadId ? <ChatScreen /> : <div className="small muted" style={{padding:16}}>Preparing computer chat...</div>}</div>
      </div>}
    </div>
  </div>;
}

function BrowserConsolePane({ session }: { session: BrowserSessionDto }) {
  const sessionId = session.id;
  const [nav, setNav] = useState(session.url || 'https://www.google.com/');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shotKey, setShotKey] = useState(0);
  const [control, setControl] = useState(session.controlState || 'agent');
  const [status, setStatus] = useState(session.status || 'active');
  const [currentUrl, setCurrentUrl] = useState(session.url || 'https://www.google.com/');
  const previewRef = (null as any);

  useEffect(() => { setNav(session.url || 'https://www.google.com/'); setCurrentUrl(session.url || 'https://www.google.com/'); setControl(session.controlState || 'agent'); setStatus(session.status || 'active'); }, [session.id]);
  useEffect(() => { const t = setInterval(() => setShotKey(k => k + 1), control === 'human' ? 1500 : 3500); return () => clearInterval(t); }, [sessionId, control]);

  const controlling = control === 'human' || status === 'human_control';
  const shotUrl = `/v1/browser/sessions/${encodeURIComponent(sessionId)}/screenshot?t=${shotKey}`;

  const send = async (path: string, body: any) => {
    setBusy(true); setErr('');
    try {
      const res = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || data?.message || `Request failed (${res.status})`);
      const s = data?.session;
      if (s?.url) { setCurrentUrl(s.url); setNav((v) => v || s.url); }
      if (s?.controlState) setControl(s.controlState);
      if (s?.status) setStatus(s.status);
      setShotKey(k => k + 1);
    } catch (e: any) { setErr(e?.message || String(e)); }
    finally { setBusy(false); }
  };

  const clickShot = async (e: any) => {
    if (!controlling) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1280);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 800);
    await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'click', x, y, actor: 'human' });
  };

  const toggleControl = async () => {
    const action = controlling ? 'return_to_agent' : 'take_control';
    await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/control`, { action });
  };

  return <div className="browser-window-console">
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
      <span className="chip" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>Browser / Playwright</span>
      <span className="chip" style={{ background: controlling ? 'var(--violet-soft, #efeafd)' : 'var(--surface-2)' }}>{controlling ? 'Human control' : 'Agent control'}</span>
      <Btn small primary icon={Monitor} disabled={busy} onClick={() => void toggleControl()}>{controlling ? 'Return to agent' : 'Take control'}</Btn>
      <Btn small icon={ExternalLink} onClick={() => window.open(currentUrl || nav, '_blank', 'noopener,noreferrer')}>Open URL (separate browser)</Btn>
      <Btn small danger icon={X} disabled={busy} onClick={async () => { await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/close`, {}); setStatus('closed'); }}>Close session</Btn>
    </div>
    <div className="small muted" style={{ marginBottom: 10 }}>Live preview is the real Playwright session. Click Take control, click a field in the preview, then type directly (keyboard/paste supported) or use controls below. Opening the URL in a separate tab is a different browser and will not clear this session CAPTCHA.</div>
    <div className="row" style={{ gap: 8, marginBottom: 8 }}>
      <input className="field" value={nav} onChange={(e: any) => setNav(e.target.value)} placeholder="https://www.google.com/" style={{ flex: 1 }} />
      <Btn small primary disabled={busy || !nav.trim()} onClick={() => void send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/navigate`, { url: nav.trim(), actor: controlling ? 'human' : 'agent' })}>Navigate</Btn>
      <Btn small disabled={busy} onClick={() => setShotKey(k => k + 1)}>Refresh</Btn>
    </div>
    <div className="row" style={{ gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
      <input className="field" value={text} onChange={(e: any) => setText(e.target.value)} placeholder="Type text..." style={{ flex: 1, minWidth: 180 }} onKeyDown={(e: any) => { if (e.key === 'Enter' && text.trim()) { e.preventDefault(); const v = text; setText(''); void send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'text', text: v, actor: controlling ? 'human' : 'agent' }); } }} />
      <Btn small disabled={busy || !text.trim()} onClick={async () => { const v = text; setText(''); await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'text', text: v, actor: controlling ? 'human' : 'agent' }); }}>Send text</Btn>
      <Btn small disabled={busy} onClick={async () => { await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'key', key: 'Control+A', actor: controlling ? 'human' : 'agent' }); await send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'key', key: 'Backspace', actor: controlling ? 'human' : 'agent' }); setText(''); }}>Clear field</Btn>
      <Btn small disabled={busy} onClick={() => void send(`/v1/browser/sessions/${encodeURIComponent(sessionId)}/input`, { type: 'scroll', deltaY: 500, actor: controlling ? 'human' : 'agent' })}>Scroll</Btn>
    </div>
    {err && <div className="small" style={{ color: 'var(--danger, #b42318)', marginBottom: 10 }}>{err}</div>}
    <div style={{ border: '1px solid var(--line)', borderRadius: 14, overflow: 'hidden', background: '#111', minHeight: 320 }}>
      <img src={shotUrl} alt="Browser session screenshot" onClick={clickShot} style={{ width: '100%', display: 'block', minHeight: 320, maxHeight: 640, objectFit: 'contain', cursor: controlling ? 'crosshair' : 'default' }} onError={(e: any) => { e.currentTarget.style.opacity = '0.25'; }} />
    </div>
    <div className="small muted" style={{ marginTop: 10 }}>Session {sessionId} - control: {control} - provider: {session.provider || 'playwright-worker'}</div>
    <div className="small muted" style={{ marginTop: 4 }}>{controlling ? 'Human control active: clicks/type/scroll are sent as human actions. Agent automation should pause for this session.' : 'Agent control active. Take control to interact directly; Return to agent resumes same session.'}</div>
  </div>;
}

export function BrowserWindowView() {
  const { workspace, newThread, setThreadId, threads, notify, computeModeByThread, setComputeMode } = useStore() as any;
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const requested = params.get('session') || '';
  const [sessionId, setSessionId] = useState<string>(requested);
  const [creating, setCreating] = useState(false);
  const [chatThreadId, setChatThreadId] = useState<string | null>('main');
  const [browserThreadId, setBrowserThreadId] = useState<string | null>(null);

  const browserSessions = (workspace?.browsers || []).filter((b: any) => b.mode !== 'desktop');
  const session = browserSessions.find((b: any) => b.id === sessionId) || browserSessions[0] || null;

  useEffect(() => { if (!sessionId && browserSessions[0]?.id) setSessionId(browserSessions[0].id); }, [sessionId, browserSessions.map((b: any) => b.id).join('|')]);

  useEffect(() => {
    const existing = (threads || []).find((t: any) => !t.archived && t.name === 'Browser');
    if (existing) { setChatThreadId(existing.id); setThreadId(existing.id); return; }
    const main = (threads || []).find((t: any) => t.main) || (threads || [])[0];
    const id = main?.id || 'main';
    setChatThreadId(id); setThreadId(id);
  }, [(threads || []).map((t: any) => t.id + ':' + t.archived + ':' + t.name + ':' + (t.main?'1':'0')).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const mode: 'browser' | 'desktop' = (computeModeByThread?.[chatThreadId || ''] || 'browser');

  const ensureBrowserThread = async () => {
    if (browserThreadId) return browserThreadId;
    const existing = (threads || []).find((t: any) => !t.archived && t.name === 'Browser');
    if (existing) { setBrowserThreadId(existing.id); return existing.id; }
    const id = await newThread({ name: 'Browser', select: false });
    if (id) setBrowserThreadId(id);
    return id || 'main';
  };

  const startSession = async (url = 'https://www.google.com/') => {
    setCreating(true);
    try {
      const tid = await ensureBrowserThread();
      const res = await api.post<{ session: BrowserSessionDto }>('/v1/browser/sessions', { threadId: tid, url, title: new URL(url).hostname.replace(/^www\./, '') || 'Browser session' });
      const s = res.session;
      setSessionId(s.id);
      const next = new URL(window.location.href);
      next.searchParams.set('view', 'browser');
      next.searchParams.set('session', s.id);
      window.history.replaceState({}, '', next.toString());
      notify('Browser session opened.');
    } catch (e: any) {
      notify(e?.message || 'Failed to open browser session.');
    } finally { setCreating(false); }
  };

  const goDesktop = () => { const u = new URL(window.location.href); u.search = '?view=desktop'; u.hash = ''; window.location.href = u.toString(); };
  const openControlWindow = () => { if (session?.id) openBrowserWindow(session.id); else openBrowserWindow(); };

  return <div className="desktop-window-view">
    <div className="desktop-console-head">
      <div className="row" style={{ gap: 10, minWidth: 0 }}>
        <div className="link-icon" style={{ width: 34, height: 34, background: 'var(--accent-soft)' }}><Globe2 size={18} color="var(--accent)" /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>Browser session</div>
          <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{session?.url || 'Open a live Playwright browser session'}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <span className="chip">Computer</span>
        <Btn small icon={ExternalLink} onClick={openControlWindow}>Open control window</Btn>
        <Btn small primary icon={Globe2} disabled={creating} onClick={() => void startSession('https://www.google.com/')}>{creating ? 'Opening…' : 'New Google session'}</Btn>
      </div>
    </div>
    <div className="desktop-console-main with-chat chat-right desktop-window-main">
      <div className="desktop-console-pane">
        <div className="desktop-console-body desktop-window-body" style={{ padding: 16, overflow: 'auto', background: 'var(--bg)' }}>
          {session ? <BrowserConsolePane key={session.id} session={session} /> : <div className="desktop-console-loading" role="status" style={{ position: 'static', minHeight: 320 }}>
            <Globe2 size={28} color="var(--muted)" />
            <div style={{ fontWeight: 600 }}>No browser session selected</div>
            <div className="muted" style={{ maxWidth: 420 }}>Open a real Playwright browser session, then use Human control to click/type/scroll in the live preview.</div>
            <Btn primary icon={Globe2} disabled={creating} onClick={() => void startSession('https://www.google.com/')}>{creating ? 'Opening…' : 'Open https://www.google.com/'}</Btn>
          </div>}
        </div>
        <div className="desktop-console-foot"><div className="small muted">Main chart shows the live browser session. Side chat stays available for instructions while you work.</div></div>
      </div>
      <div className="desktop-console-chat desktop-window-chat" aria-label="Chat">
        <div className="desktop-console-chat-inner">{chatThreadId ? <ChatScreen /> : <div className="small muted" style={{padding:16}}>Preparing side chat...</div>}</div>
      </div>
    </div>
  </div>;
}

export function DesktopWindowView() {
  const { setThreadId, threads } = useStore() as any;
  const [frameKey, setFrameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [computerThreadId, setComputerThreadId] = useState<string | null>('main');

  useEffect(() => {
    // Reuse an existing Computer thread; fall back to main chat instead of creating duplicates.
    const existing = (threads || []).find((t: any) => !t.archived && t.name === 'Computer');
    if (existing) { setComputerThreadId(existing.id); setThreadId(existing.id); return; }
    setComputerThreadId('main');
    setThreadId('main');
  }, [(threads || []).map((t: any) => t.id + ':' + t.archived + ':' + t.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => setLoaded(true), 2500);
    return () => clearTimeout(t);
  }, [frameKey]);

  const copyUrl = async () => {
    try { await navigator.clipboard?.writeText(DESKTOP_URL); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const reload = () => { setLoaded(false); setFrameKey((k) => k + 1); };

  return <div className="desktop-window-view">
    <div className="desktop-console-head">
      <div className="row" style={{ gap: 10, minWidth: 0 }}>
        <div className="link-icon" style={{ width: 34, height: 34, background: 'var(--accent-soft)' }}><Monitor size={18} color="var(--accent)" /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>Live desktop</div>
          <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{DESKTOP_URL}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <Btn small icon={RefreshCw} onClick={reload}>Refresh</Btn>
        <Btn small icon={Copy} onClick={() => void copyUrl()}>{copied ? 'Copied' : 'Copy URL'}</Btn>
        <Btn small primary icon={ExternalLink} onClick={() => window.open(DESKTOP_URL, '_blank', 'noopener,noreferrer')}>Raw desktop</Btn>
      </div>
    </div>
    <div style={{ padding: '0 16px 12px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
    </div>
    <div className="desktop-console-main with-chat chat-right desktop-window-main">
      <div className="desktop-console-pane">
        <div className="desktop-console-body desktop-window-body">
          {!loaded && <div className="desktop-console-loading" role="status">
            <Monitor size={28} color="var(--muted)" />
            <div style={{ fontWeight: 600 }}>Connecting to live desktop</div>
            <div className="muted">If it doesn&apos;t load, the desktop container may be stopped or embedding may be blocked. Keep only one desktop window open to avoid primary-client takeover.</div>
          </div>}
          <iframe key={frameKey} title="Helm live desktop" src={DESKTOP_URL} className="desktop-console-frame desktop-window-frame" allow="clipboard-read; clipboard-write; fullscreen" onLoad={() => setLoaded(true)} />
        </div>
        <div className="desktop-console-foot"><div className="small muted">Interactive KDE desktop. Use Raw desktop if embedding is limited.</div></div>
      </div>
      <div className="desktop-console-chat desktop-window-chat" aria-label="Chat">
        <div className="desktop-console-chat-inner">{computerThreadId ? <ChatScreen /> : <div className="small muted" style={{padding:16}}>Preparing computer chat...</div>}</div>
      </div>
    </div>
  </div>;
}
