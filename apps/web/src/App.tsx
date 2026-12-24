import { useEffect, useState } from 'react';
import { api } from './api';
import { useStore } from './store';
import { errText, go, useHash, type Any } from './volunteer/common';
import Dashboard from './volunteer/Dashboard';
import Landing from './volunteer/Landing';
import Login from './volunteer/Login';

// Routes: #/ landing, #/login and #/signup, #/invite/<token>, #/app/<page> dashboard.
const INVITE = 'vol.invite'; // survives the Google sign-in round trip
export default function AppShell() {
  const { authRequired, shellReady, shellError, refresh, notify } = useStore() as Any;
  const hash = useHash();
  const [invite, setInvite] = useState<Any>(null), [notice, setNotice] = useState('');
  const token = hash.match(/^#\/invite\/([\w-]+)/)?.[1];

  useEffect(() => {
    if (!shellReady) return;
    if (token) sessionStorage.setItem(INVITE, token);
    const t = token ?? sessionStorage.getItem(INVITE);
    if (!t) return;
    if (authRequired) { if (token) { setInvite({ organization: 'an organisation', role: 'volunteer', pending: true }); go('#/login'); } return; }
    sessionStorage.removeItem(INVITE);
    api.post<Any>('/v1/vol/invites/accept', { token: t }).then(() => notify('Invitation accepted. Welcome!')).catch((e) => notify(errText(e))).finally(() => { setInvite(null); go('#/app'); });
  }, [shellReady, authRequired, token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // after sign-in continue in the dashboard; signed out, dashboard links lead to the sign-in page
    if (!shellReady || token) return;
    if (!authRequired && !hash.startsWith('#/app')) go('#/app');
    if (authRequired && hash.startsWith('#/app')) { setNotice('Please sign in to continue.'); go('#/login'); }
    if (authRequired && hash === '#/') setNotice('');
  }, [shellReady, authRequired, hash, token]);

  if (!shellReady) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#737a75' }}>Loading…</div>;
  if (authRequired) return /^#\/(login|signup)/.test(hash) ? <Login signup={hash.startsWith('#/signup')} invite={invite} notice={notice} /> : <Landing />;
  if (shellError) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', textAlign: 'center' }}><div><p role="alert">{shellError}</p><button className="btn" onClick={refresh}>Try again</button></div></div>;
  return token || sessionStorage.getItem(INVITE) ? null : <Dashboard />;
}
