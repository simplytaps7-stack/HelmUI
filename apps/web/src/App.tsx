// @ts-nocheck
import { useStore } from './store';
import TaxLanding from './tax/Landing';
import TaxWorkspace from './tax/Workspace';

export default function AppShell() {
  const { authRequired, shellReady, shellError, signInWithGoogle, signInDev, toast } = useStore() as any;
  if (!shellReady) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f6f7f4', color: '#78847e', fontFamily: 'DM Sans, Arial, sans-serif' }}>{shellError ? `Could not load the workspace: ${shellError}` : 'Loading workspace…'}</div>;
  if (authRequired) return <TaxLanding onGoogle={signInWithGoogle} onDev={signInDev} notice={toast || ''} />;
  return <TaxWorkspace />;
}
