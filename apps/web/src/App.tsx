import { useStore } from './store';
import Website from './companion/Website';
import LandingPage from './companion/LandingPage';
import LoginPage from './companion/LoginPage';
import Dashboard from './companion/Dashboard';

// Website (/) -> landing (?page=welcome) -> login (?page=login) -> dashboard (any address once signed in).
const query = new URLSearchParams(window.location.search); // read once: the store removes auth_error from the address
const authError = query.get('auth_error') || '';

export default function AppShell() {
  const { authRequired, shellReady } = useStore() as any;
  if (!shellReady) return <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f7f5f0', color: '#5d665f', fontSize: 18 }}>Opening Helm…</div>;
  if (!authRequired) return <Dashboard />;
  const page = authError ? 'login' : new URLSearchParams(window.location.search).get('page');
  if (page === 'login') return <LoginPage error={authError && `Google sign-in did not work: ${authError}`} />;
  return page === 'welcome' ? <LandingPage /> : <Website />;
}
