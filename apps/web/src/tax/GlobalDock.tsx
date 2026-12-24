// Floating Helm chat on every workspace page (same as the other domains): the main chat thread, with Browser/Computer mode.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { UiCardView } from '../GenerativeCards';
import { AssistantMarkdown } from '../markdown';

export default function GlobalDock({ onOpenChat, toast }: { onOpenChat: () => void; toast: (m: string) => void }) {
  const store = useStore() as any;
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const [size, setSize] = useState(() => { try { const v = JSON.parse(localStorage.getItem('helm.aiDock.size') || ''); return { w: Math.min(1400, Math.max(360, Number(v.w) || 520)), h: Math.min(1100, Math.max(420, Number(v.h) || 760)) }; } catch { return { w: 520, h: 760 }; } });
  useEffect(() => { try { localStorage.setItem('helm.aiDock.size', JSON.stringify(size)); } catch {} }, [size]);
  const resize = (e: React.MouseEvent) => {
    e.preventDefault(); const x = e.clientX, y = e.clientY, w = size.w, h = size.h;
    const move = (ev: MouseEvent) => setSize({ w: Math.min(Math.max(360, window.innerWidth - 24), Math.max(360, w + x - ev.clientX)), h: Math.min(Math.max(420, window.innerHeight - 110), Math.max(420, h + y - ev.clientY)) });
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  const thread = (store.threads || []).find((t: any) => t.id === store.threadId) || (store.threads || [])[0];
  const msgs = (thread?.messages || []).filter((m: any) => (m.role === 'user' || m.role === 'assistant') && (m.text || m.role === 'user' || m.cards?.length)).slice(-12);
  const busy = !!store.aiBusy; const box = useRef(null as HTMLDivElement | null); const last: any = msgs[msgs.length - 1];
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [open, msgs.length, last?.id, String(last?.text || '').length, busy]);
  const ask = (text = q) => { const t = text.trim(); if (!t) return; setQ(''); try { store.sendMessage(t); } catch (e: any) { toast(e?.message || 'Could not send message.'); } };
  useEffect(() => { const on = (e: Event) => { setOpen(true); ask(String((e as CustomEvent).detail || '')); }; window.addEventListener('helm:ask', on); return () => window.removeEventListener('helm:ask', on); }); // Workflows page "Run now"
  return <>
    <button className={'ai-fab' + (open ? ' open' : '')} onClick={() => setOpen((v) => !v)} aria-label={open ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={open}>
      <span className="ai-fab-ico">{open ? '\u00d7' : '\u2726'}</span>{!open && <span className="ai-fab-tag">Ask AI</span>}</button>
    {open && <div className="ai-dock" role="dialog" aria-label="AI assistant" style={{ width: `min(${size.w}px, calc(100vw - 24px))`, height: `min(${size.h}px, calc(100vh - 120px))` }}>
      <div className="ai-dock-resize" title="Drag to resize" onMouseDown={resize} />
      <div className="ai-dock-head"><div className="ai-dock-id"><span className="ai-dock-avatar">{'\u2726'}</span><div><b>Helm Assistant</b><small>Notices, workflows, browser and computer</small></div></div>
        <div className="ai-dock-actions">
          {(['browser', 'desktop'] as const).map((mode) => <button key={mode} className="ai-dock-mini ai-dock-mode" aria-pressed={store.computeMode === mode} onClick={() => store.setComputeMode?.(mode)} title={`Run agent actions in ${mode === 'browser' ? 'a browser' : 'the computer'} session`}>{mode === 'browser' ? 'Browser' : 'Computer'}</button>)}
          <button className="ai-dock-mini" onClick={() => { setOpen(false); onOpenChat(); }} title="Open full chat" aria-label="Open full chat">{'\u2197'}</button>
          <button className="ai-dock-mini" onClick={() => setOpen(false)} title="Close" aria-label="Close assistant">{'\u00d7'}</button>
        </div></div>
      <div className="ai-dock-msgs" ref={box}>
        {!msgs.length && <div className="ai-dock-msg ai">Ready to help. Ask which notices are due, run "Tax notice reply" on a notice, research a section in the browser, or work on the computer. Approvals stay with you.</div>}
        {msgs.map((m: any, i: number) => <div key={m.id || i}><div className={'ai-dock-msg ' + (m.role === 'user' ? 'me' : 'ai')}>{m.role !== 'user' && String(m.text || '').trim() ? <AssistantMarkdown text={String(m.text)} /> : (String(m.text || '').trim() || (m.role === 'assistant' && busy ? 'Thinking\u2026' : ''))}</div>
          {(m.cards || []).filter((c: any) => c?.type === 'ui' && (c.card?.kind === 'workflow_run' || c.card?.kind === 'table')).map((c: any, j: number) => <UiCardView key={c.card.runId || j} card={c.card} messageId={m.id} />)}</div>)}
        {busy && !last?.text && <div className="ai-dock-msg ai">Thinking{'\u2026'}</div>}
      </div>
      <div className="ai-dock-suggest">{['Which notices are due this week?', 'Run Tax notice reply on the most urgent notice', 'Research Section 142(1) on incometaxindia.gov.in'].map((s) => <button key={s} disabled={busy} onClick={() => ask(s)}>{s}</button>)}</div>
      <div className="ai-dock-compose"><textarea rows={3} placeholder="Ask Helm..." aria-label="Message to Helm" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} />
        <button className="ai-dock-send" aria-label="Send" onClick={() => ask()} disabled={busy || !q.trim()}>{busy ? '\u2026' : '\u2191'}</button></div>
    </div>}
  </>;
}
