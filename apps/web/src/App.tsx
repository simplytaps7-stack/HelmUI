import { useEffect } from 'react';
import { useStore } from './store';
import { TaxLanding } from './tax/Landing';
import TaxWorkspace from './tax/Workspace';
import ClientUpload from './tax/ClientUpload';

export default function AppShell() {
  const { authRequired, shellReady, workspace, signInWithGoogle, signInDev, signOut, toast } = useStore() as any;
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#fbfcfa'); }, []);

  const link = location.pathname.match(/^\/r\/([\w-]{20,})$/); // client upload link: no login (TN-2 / G6)
  if (link) return <ClientUpload token={link[1]} />;

  if (!shellReady) {
    return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#fbfcfa',color:'#718078',fontFamily:'DM Sans,Arial,sans-serif'}}>Loading workspace…</div>;
  }

  if (authRequired) {
    return <TaxLanding onGoogleSignIn={() => signInWithGoogle()} onDevSignIn={() => signInDev()} notice={toast || ''} />;
  }

  return <TaxWorkspace userName={workspace?.profile?.name || 'Tax Consultant'} onSignOut={() => void signOut()} />;
}
