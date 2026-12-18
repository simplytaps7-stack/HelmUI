import { useMemo, useState, useEffect, useRef } from 'react';
import { useStore } from './store';
import { RealEstateLanding } from './real-estate/Landing';
import RealEstateWorkspace from './real-estate/Workspace';
import './real-estate/real-estate.css';
import './real-estate/real-estate-workspace.css';

export default function AppShell() {
  const { authRequired, shellReady, workspaceRole, setWorkspaceRole, signInWithGoogle, signInDev, toast } = useStore() as any;

  // Apply pending role from Google OAuth roundtrip
  useEffect(() => {
    if (!shellReady || authRequired) return;
    try {
      const pending = localStorage.getItem('helm:pendingWorkspaceRole');
      if (pending === 'agent' || pending === 'broker') {
        localStorage.removeItem('helm:pendingWorkspaceRole');
        if (workspaceRole !== pending) void setWorkspaceRole(pending);
      }
    } catch {}
  }, [shellReady, authRequired]);

  if (!shellReady) {
    return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#f7f6f3',color:'#77736f',fontFamily:'DM Sans,Arial,sans-serif'}}>Loading workspace…</div>;
  }

  if (authRequired) {
    return <RealEstateLanding role={workspaceRole || 'broker'} onRoleChange={(r)=>void setWorkspaceRole(r).catch(()=>{})} onGoogleSignIn={signInWithGoogle} onDevSignIn={signInDev} notice={toast || ''} />;
  }

  return <RealEstateWorkspace notify={(m:string)=>toast(m)} />;
}

