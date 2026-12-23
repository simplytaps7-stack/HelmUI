// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';

// Notification list plus optional alerts on this device: while Helm is open always, and with Helm closed when the server has VAPID keys.
export function useNotifications(say) {
  const [list, setList] = useState([]);
  const [desktop, setDesktop] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('helm.desktopAlerts') === 'on');
  const seen = useRef(null);
  useEffect(() => {
    let stop = false;
    const load = async () => { try { const all = (await api.get('/v1/notifications')).notifications || []; if (stop) return;
      if (seen.current && desktop) for (const n of all.filter((x) => !x.read && !seen.current.has(x.id)).slice(0, 3)) new Notification(n.title, { body: n.body, tag: n.id });
      seen.current = new Set(all.map((x) => x.id)); setList(all); } catch { /* the next round tries again */ } };
    void load(); const t = setInterval(load, 30_000); return () => { stop = true; clearInterval(t); };
  }, [desktop]);
  const read = async (id) => { try { if (id) await api.patch(`/v1/notifications/${id}/read`, {}); else await api.post('/v1/notifications/read-all', {}); setList((ns) => ns.map((n) => (!id || n.id === id ? { ...n, read: true } : n))); } catch { say('Could not mark it as read. Please try again.'); } };
  const toggleDesktop = async () => {
    if (typeof Notification === 'undefined') return say('This browser does not support alerts.');
    if (desktop) {
      localStorage.setItem('helm.desktopAlerts', 'off'); setDesktop(false);
      try { const sub = await (await navigator.serviceWorker?.getRegistration('/sw.js'))?.pushManager.getSubscription(); if (sub) { await api.post('/v1/notifications/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch { /* already gone */ }
      return say('Alerts are off on this device.');
    }
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return say('Alerts are blocked in your browser settings.');
    localStorage.setItem('helm.desktopAlerts', 'on'); setDesktop(true);
    let background = false;
    try {
      const { publicKey } = await api.get('/v1/notifications/push/key');
      if (publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4)), (c) => c.charCodeAt(0));
        const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await api.post('/v1/notifications/push/subscribe', sub.toJSON()); background = true;
      }
    } catch { /* alerts still work while Helm is open */ }
    say(background ? 'Alerts are on, also while Helm is closed.' : 'Alerts are on while Helm is open.');
  };
  return { list, unread: list.filter((n) => !n.read).length, desktop, read, toggleDesktop };
}
