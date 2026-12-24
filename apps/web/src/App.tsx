// @ts-nocheck
// Website → sign-in → workspace.
import { lazy, Suspense } from 'react';
import { useStore } from './store';
import { useRoute } from './legal/kit';
import { Landing, Login } from './legal/Site';

const Workspace = lazy(() => import('./legal/Workspace'));
const Wait = () => <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#faf7f2', color: '#5b6a7f', fontFamily: 'DM Sans,Arial,sans-serif' }}>Opening your workspace…</div>;

export default function AppShell() {
  const { authRequired, shellReady } = useStore() as any; const [route, go] = useRoute();
  if (!shellReady) return <Wait />;
  if (!authRequired) return <Suspense fallback={<Wait />}><Workspace /></Suspense>;
  const page = route.page;
  if (!page) return <Landing go={(p) => go({ page: p })} />;
  // A deep link while signed out shows sign-in and then opens that same page.
  const auth = ['login', 'signup'].includes(page);
  return <Login mode={page === 'signup' ? 'signup' : 'login'} setMode={(m) => go({ page: m }, true)} home={() => go({})} onDone={() => { if (auth) go({ page: 'dashboard' }, true); }} />;
}
