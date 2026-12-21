import { useEffect } from 'react';
import { useStore } from './store';
import { TaxLanding } from './tax/Landing';
import TaxWorkspace from './tax/Workspace';

export default function AppShell() {
  const { authRequired, shellReady, workspace, signInWithGoogle, signInDev, signOut, toast } = useStore() as any;
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#fbfcfa'); }, []);

  if (!shellReady) {
    return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#fbfcfa',color:'#718078',fontFamily:'DM Sans,Arial,sans-serif'}}>Loading workspace…</div>;
  }

  if (authRequired) {
    return <TaxLanding onGoogleSignIn={() => signInWithGoogle()} onDevSignIn={() => signInDev()} notice={toast || ''} />;
  }

  return <TaxWorkspace userName={workspace?.profile?.name || 'Tax Consultant'} onSignOut={() => void signOut()} />;
}
