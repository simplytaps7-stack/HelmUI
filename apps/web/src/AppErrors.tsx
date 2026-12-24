// @ts-nocheck
import React, { lazy, useEffect, useState } from 'react';

// One place for "something broke" in the UI: a banner for server/network/runtime errors and a crash screen instead of a blank page.
export const reportAppError = (detail: { kind: 'server' | 'network' | 'app' | 'ok'; message?: string; hint?: string }) =>
  window.dispatchEvent(new CustomEvent('helm:app-error', { detail }));

// "Failed to fetch dynamically imported module" and friends: the page asked for a file of an older version of the app
// (dev server restarted / re-bundled after a pull or a new package, or a new deploy removed old files). A reload fixes it.
export const isStaleModuleError = (e) => /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed|Outdated Optimize Dep/i.test(String(e?.message || e || ''));
const RELOAD_KEY = 'helm.staleReloadAt';
// Reload at most once per 30 s, so a real outage shows a message instead of a reload loop.
export function reloadOnceForUpdate() {
  try { const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0); if (Date.now() - last < 30_000) return false; sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { return false; }
  location.reload(); return true;
}
const STALE_MSG = 'HelmUI was updated while this page was open, so part of the page could not load. Reload to get the latest version.';
const STALE_HINT = 'Running it yourself? Check that the web terminal (pnpm dev) is still running, then reload.';
// React.lazy that survives a stale module: reload once, otherwise fail with a plain message.
export const lazyRetry = (load) => lazy(() => load().catch((e) => {
  if (isStaleModuleError(e) && reloadOnceForUpdate()) return new Promise(() => {}); // page is reloading
  throw e;
}));
if (typeof window !== 'undefined') window.addEventListener('vite:preloadError', (e) => { if (reloadOnceForUpdate()) e.preventDefault(); });

const box = { position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 99999, maxWidth: 'min(720px, calc(100vw - 16px))', width: 'max-content',
  background: '#fff4f2', color: '#7a1d10', border: '1px solid #f1b5aa', borderRadius: 12, padding: '10px 14px', boxShadow: '0 6px 24px rgba(0,0,0,.12)', font: '14px/1.4 system-ui, sans-serif', display: 'flex', gap: 10, alignItems: 'flex-start' };
const btn = { border: '1px solid #e39a8c', background: '#fff', color: '#7a1d10', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', font: 'inherit', whiteSpace: 'nowrap' };
const TITLE = { server: 'Server error', network: 'Cannot reach the server', app: 'Something went wrong in the app' };

export function AppErrorBanner() {
  const [err, setErr] = useState(null);
  useEffect(() => {
    const onReport = (e) => setErr(e.detail.kind === 'ok' ? (cur) => (cur?.kind === 'app' ? cur : null) : e.detail);
    const onError = (e) => { if (e.message && !String(e.message).includes('ResizeObserver')) setErr(isStaleModuleError(e.message) ? { kind: 'app', message: STALE_MSG, hint: STALE_HINT } : { kind: 'app', message: e.message }); };
    const onRejection = (e) => { const r = e.reason; if (r?.name === 'ApiClientError' || r?.name === 'AbortError') return; if (isStaleModuleError(r) && reloadOnceForUpdate()) return; setErr(isStaleModuleError(r) ? { kind: 'app', message: STALE_MSG, hint: STALE_HINT } : { kind: 'app', message: String(r?.message || r || 'unknown error') }); };
    window.addEventListener('helm:app-error', onReport); window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onRejection);
    return () => { window.removeEventListener('helm:app-error', onReport); window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, []);
  if (!err) return null;
  return (
    <div role="alert" data-testid="app-error-banner" style={box}>
      <span aria-hidden="true">⚠️</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>{TITLE[err.kind] || 'Error'}</strong>
        <div style={{ wordBreak: 'break-word' }}>{err.message}</div>
        {err.hint && <div style={{ opacity: 0.85, marginTop: 4 }}>{err.hint}</div>}
      </div>
      <button style={btn} onClick={() => location.reload()}>Retry</button>
      <button style={btn} aria-label="Dismiss error" onClick={() => setErr(null)}>✕</button>
    </div>
  );
}

export class AppErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('[helm-web] screen crashed:', error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    const e = this.state.error;
    if (isStaleModuleError(e)) return (
      <div role="alert" data-testid="app-stale" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, font: '15px/1.5 system-ui, sans-serif', background: '#fafafa' }}>
        <div style={{ maxWidth: 560, width: '100%', background: '#fff', border: '1px solid #eee', borderRadius: 16, padding: 24, boxShadow: '0 8px 30px rgba(0,0,0,.06)' }}>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>A newer version is ready</h1>
          <p style={{ margin: '0 0 8px', color: '#444' }}>{STALE_MSG} Your data is safe.</p>
          <p style={{ margin: 0, color: '#666', fontSize: 14 }}>{STALE_HINT}</p>
          <button style={{ ...btn, marginTop: 14, padding: '8px 16px' }} onClick={() => { try { sessionStorage.removeItem(RELOAD_KEY); } catch {} location.reload(); }}>Reload</button>
        </div>
      </div>
    );
    return (
      <div role="alert" data-testid="app-crash" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, font: '15px/1.5 system-ui, sans-serif', background: '#fafafa' }}>
        <div style={{ maxWidth: 640, width: '100%', background: '#fff', border: '1px solid #eee', borderRadius: 16, padding: 24, boxShadow: '0 8px 30px rgba(0,0,0,.06)' }}>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>The app hit an error</h1>
          <p style={{ margin: '0 0 12px', color: '#444' }}>Your data is safe. Reload to continue; if it keeps happening, send this message to support.</p>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#fff4f2', color: '#7a1d10', padding: 12, borderRadius: 10, maxHeight: 220, overflow: 'auto', fontSize: 13 }}>{String(e?.message || e)}{e?.stack ? '\n\n' + String(e.stack).split('\n').slice(1, 6).join('\n') : ''}</pre>
          <button style={{ ...btn, marginTop: 12, padding: '8px 16px' }} onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
