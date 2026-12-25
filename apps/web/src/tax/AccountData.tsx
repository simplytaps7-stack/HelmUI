// Memory & settings: download all your data, or delete the account.
import { useState } from 'react';
import { api } from '../api';

export default function AccountData({ toast }: { toast: (t: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try { await api.post('/v1/me/delete', { confirm: 'DELETE' }); localStorage.clear(); location.href = '/'; }
    catch (e: any) { toast(e?.message || 'Not deleted. Try again.'); setBusy(false); }
  }
  return <section className="tx-panel" style={{ padding: 22, marginTop: 18 }}>
    <h3 style={{ margin: 0 }}>Your data</h3>
    <p className="tx-sub">Get a ZIP with your files and all your records.</p>
    <a className="tx-btn" href="/v1/me/export" download>Download my data</a>
    <h4 style={{ margin: '24px 0 4px' }}>Delete account</h4>
    <p className="tx-sub" id="tx-del-help">Removes your cases, files, chats and history for good. It cannot be undone. A tax professional may have to keep client records by law, so download them first.</p>
    <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); void remove(); }}>
      <input className="tx-search" style={{ color: 'var(--ink)' }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type DELETE" aria-label="Type DELETE to confirm" aria-describedby="tx-del-help" autoComplete="off" />
      <button className="tx-btn" style={{ color: 'var(--red)' }} disabled={busy || text !== 'DELETE'}>{busy ? 'Deleting…' : 'Delete my account'}</button>
    </form>
  </section>;
}
