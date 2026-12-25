import { useEffect } from 'react';
import { useStore } from './store';
import CaPublic from './ca/CaPublic';
import TaxWorkspace from './tax/Workspace';
import ClientUpload from './tax/ClientUpload';
import Legal from './ca/Legal';

export default function AppShell() {
  const { authRequired, shellReady, workspace, signInWithGoogle, signInDev, signOut, toast } = useStore() as any;
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#faf7f2'); }, []);

  const link = location.pathname.match(/^\/r\/([\w-]{20,})$/); // client upload link: no login (TN-2 / G6)
  if (link) return <ClientUpload token={link[1]} />;

  if (location.pathname === '/privacy' || location.pathname === '/terms') return <Legal page={location.pathname === '/terms' ? 'terms' : 'privacy'} />;

  if (!shellReady) {
    return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#faf7f2',color:'#777c83',fontFamily:'DM Sans,Arial,sans-serif'}}>Loading workspace…</div>;
  }

  // Website -> sign-in (Google, or free judge/user sign-in without Google) -> dashboard.
  if (authRequired) {
    return <CaPublic onGoogleSignIn={() => signInWithGoogle()} onDevSignIn={(email) => signInDev('agent', email)} notice={toast || ''} />;
  }

  return <TaxWorkspace userName={workspace?.profile?.name || 'Tax Consultant'} onSignOut={() => { history.replaceState(null, '', '/'); void signOut(); }} />;
}
