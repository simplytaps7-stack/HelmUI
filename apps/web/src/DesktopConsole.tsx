// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Maximize2, Minimize2, Minus, Monitor, PanelRightClose, PanelRightOpen, Plus, RefreshCw } from 'lucide-react';
import { Btn } from './ui';
import ChatScreen from './Chat';
import { useStore } from './store';

function readStoredNumber(key: string, fallback: number, min: number, max: number) {
  try {
    const raw = localStorage.getItem(key);
    const v = raw === null || raw === '' ? NaN : Number(raw); // nothing stored yet -> fallback (Number(null) is 0)
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  } catch { return fallback; }
}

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

export function DesktopConsole({ compact = false, minimal = false }: { compact?: boolean; minimal?: boolean }) {
  const { newThread, setThreadId, threads } = useStore() as any;
  const [frameKey, setFrameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [computerThreadId, setComputerThreadId] = useState<string | null>(null);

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

export function DesktopWindowView() {
  const { setThreadId, threads } = useStore() as any;
  const [frameKey, setFrameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [computerThreadId, setComputerThreadId] = useState<string | null>('main');
  const [chatOpen, setChatOpen] = useState(() => { try { return localStorage.getItem('helm.desktop.chatOpen') !== 'off'; } catch { return true; } });
  const [chatWidth, setChatWidth] = useState(() => readStoredNumber('helm.desktop.chatWidth', 420, 340, 900));
  const [zoom, setZoom] = useState(() => readStoredNumber('helm.desktop.zoom', 100, 50, 200));
  const [dragging, setDragging] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Reuse an existing Computer thread; fall back to main chat instead of creating duplicates.
    const existing = (threads || []).find((t: any) => !t.archived && t.name === 'Computer');
    if (existing) { setComputerThreadId(existing.id); setThreadId(existing.id); return; }
    const mainId = (threads || []).find((t: any) => t.main)?.id || 'main'; // the server's real main thread id, not the 'main' placeholder
    setComputerThreadId(mainId);
    setThreadId(mainId);
  }, [(threads || []).map((t: any) => t.id + ':' + t.archived + ':' + t.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => setLoaded(true), 2500);
    return () => clearTimeout(t);
  }, [frameKey]);

  useEffect(() => { try { localStorage.setItem('helm.desktop.chatOpen', chatOpen ? 'on' : 'off'); } catch {} }, [chatOpen]);
  useEffect(() => { try { localStorage.setItem('helm.desktop.chatWidth', String(chatWidth)); } catch {} }, [chatWidth]);
  useEffect(() => { try { localStorage.setItem('helm.desktop.zoom', String(zoom)); } catch {} }, [zoom]);

  const copyUrl = async () => {
    try { await navigator.clipboard?.writeText(DESKTOP_URL); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const reload = () => { setLoaded(false); setFrameKey((k) => k + 1); };
  const clampZoom = (v: number) => Math.min(200, Math.max(50, Math.round(v)));
  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    const startX = e.clientX;
    const startW = chatWidth;
    const onMove = (ev: MouseEvent) => {
      const rect = mainRef.current?.getBoundingClientRect();
      const total = rect?.width || window.innerWidth;
      const next = startW + (startX - ev.clientX);
      const max = Math.max(340, Math.min(900, total - 360));
      setChatWidth(Math.min(max, Math.max(340, next)));
    };
    const onUp = () => { setDragging(false); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const zoomScale = zoom / 100;
  const frameStyle = zoom === 100
    ? { width: '100%', height: '100%' }
    : { width: `${100 / zoomScale}%`, height: `${100 / zoomScale}%`, transform: `scale(${zoomScale})`, transformOrigin: 'top left' as const };

  return <div className={`desktop-window-view ${dragging ? 'dragging' : ''}`}>
    <div className="desktop-console-head desktop-window-head">
      <div className="row" style={{ gap: 10, minWidth: 0 }}>
        <div className="link-icon" style={{ width: 34, height: 34, background: 'var(--accent-soft)' }}><Monitor size={18} color="var(--accent)" /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>Live desktop</div>
          <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{DESKTOP_URL}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <div className="desktop-zoom-group" aria-label="Desktop size controls">
          <Btn small icon={Minus} onClick={() => setZoom((z) => clampZoom(z - 10))} title="Zoom out">{null}</Btn>
          <button className="btn small desktop-zoom-label" onClick={() => setZoom(100)} title="Reset to 100%">{zoom}%</button>
          <Btn small icon={Plus} onClick={() => setZoom((z) => clampZoom(z + 10))} title="Zoom in">{null}</Btn>
          <Btn small onClick={() => setZoom(100)}>Fit</Btn>
        </div>
        <Btn small icon={chatOpen ? PanelRightClose : PanelRightOpen} onClick={() => setChatOpen((v) => !v)}>{chatOpen ? 'Hide chat' : 'Show chat'}</Btn>
        <Btn small icon={RefreshCw} onClick={reload}>Refresh</Btn>
        <Btn small icon={Copy} onClick={() => void copyUrl()}>{copied ? 'Copied' : 'Copy URL'}</Btn>
        <Btn small primary icon={ExternalLink} onClick={() => window.open(DESKTOP_URL, '_blank', 'noopener,noreferrer')}>Raw desktop</Btn>
      </div>
    </div>
    <div ref={mainRef} className={`desktop-console-main with-chat chat-right desktop-window-main ${chatOpen ? '' : 'chat-closed'}`} style={chatOpen ? { ['--desktop-chat-width' as any]: `${chatWidth}px` } : undefined}>
      <div className="desktop-console-pane desktop-window-pane">
        <div className="desktop-console-body desktop-window-body">
          {!loaded && <div className="desktop-console-loading" role="status">
            <Monitor size={28} color="var(--muted)" />
            <div style={{ fontWeight: 600 }}>Connecting to live desktop</div>
            <div className="muted">If it doesn&apos;t load, the desktop container may be stopped or embedding may be blocked.</div>
          </div>}
          <div className="desktop-frame-viewport">
            <div className="desktop-frame-scale" style={frameStyle}>
              <iframe key={frameKey} title="Helm live desktop" src={DESKTOP_URL} className="desktop-console-frame desktop-window-frame" allow="clipboard-read; clipboard-write; fullscreen" onLoad={() => setLoaded(true)} />
            </div>
          </div>
        </div>
        <div className="desktop-console-foot"><div className="small muted">Drag the divider to resize. Use +/- to zoom the desktop view. Use Raw desktop if embedding is limited.</div></div>
      </div>
      {chatOpen && <div className="desktop-splitter" role="separator" aria-orientation="vertical" aria-label="Resize chat panel" title="Drag to resize" onMouseDown={startDrag} />}
      {chatOpen && <div className="desktop-console-chat desktop-window-chat" aria-label="Chat" style={{ width: chatWidth, minWidth: 340, maxWidth: 900 }}>
        <div className="desktop-console-chat-inner">{computerThreadId ? <ChatScreen /> : <div className="small muted" style={{padding:16}}>Preparing computer chat...</div>}</div>
      </div>}
    </div>
  </div>;
}
