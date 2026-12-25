import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Notice } from './rules';

// TN-3..6 case panels. The server decides and records everything; these panels only call it and show its answer.
type Act = (path: string, body?: any) => Promise<any>;
type Save = (id: string, patch: Record<string, unknown>, event?: string) => Promise<Notice>;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
// Model replies use **bold**; render that, show everything else as plain text.
const bold = (t: string) => String(t).split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
const CA_ONLY = 'Only a CA in your firm can do this';
export const draftReady = (n: Notice) => !!n.draft && n.draft.checks.every((c) => c.ok) && !!n.draft.validation?.ready;
export const SUBMITTED = ['Submitted', 'Awaiting department action', 'Further information requested', 'Hearing scheduled', 'Assessment completed', 'Demand raised', 'Relief granted', 'Appeal required', 'Closed'];
const SUPPORT = ['Fully supported', 'Partially supported', 'Requires further evidence', 'Requires legal interpretation', 'Requires taxpayer clarification', 'Requires CA decision', 'Not applicable'];

/** WU-07 findings + WU-10 strategy checkpoint (shown under the issue register). */
export function Investigation({ n, role, act, save, busy }: { n: Notice; role: string; act: Act; save: Save; busy: string }) {
  const s = n.strategy, frozen = SUBMITTED.includes(n.status);
  const setRow = (k: number, patch: any) => save(n.id, { strategy: { rows: s.rows.map((r: any, i: number) => (i === k ? { ...r, ...patch } : r)) } }).catch(() => {});
  return <div className="tx-panel" style={{ padding: 18, marginTop: 12 }} data-testid="investigation">
    <div className="tx-panel-head" style={{ padding: 0 }}><div><h3 className="tx-h">Investigation &amp; response strategy</h3><p className="tx-sub">Each issue compared with the matched records. The strategy must be validated by a CA before Helm drafts.</p></div>
      {!frozen && <button className="tx-btn" disabled={!!busy} onClick={() => act('investigate')}>{busy === 'investigate' ? 'Investigating…' : n.findings?.length ? '↻ Re-run investigation' : '⌕ Run investigation'}</button>}</div>
    {!n.findings?.length ? <p className="tx-sub">Run Find &amp; verify evidence first, then the investigation.</p> : <>
      {n.findings.map((f: any) => <div key={f.issue} className="tx-panel tx-issue" style={{ marginTop: 8 }}>
        <div className="tx-eyebrow">{f.issue} · {f.support}</div><h4 style={{ fontSize: 13 }}>{f.departmentPosition}</h4><p style={{ fontSize: 12 }}>{f.finding}</p>
        {f.supporting.length > 0 && <div className="tx-sub" style={{ fontSize: 11 }}>Supports: {f.supporting.join('; ')}</div>}
        {f.contradicting.length > 0 && <div style={{ fontSize: 11, color: '#a3412c' }}>Contradicts: {f.contradicting.join('; ')}</div>}
        {f.caQuestions.length > 0 && <ul style={{ fontSize: 11, margin: '4px 0', paddingLeft: 18 }}>{f.caQuestions.map((q: string) => <li key={q}>{q}</li>)}</ul>}
      </div>)}
      <h4 style={{ margin: '14px 0 6px' }}>Response strategy {s?.validatedBy ? <span className="tx-pill tx-normal">Validated by {s.validatedBy}</span> : <span className="tx-pill tx-high">Not validated</span>}</h4>
      <div className="tx-table-wrap"><table><thead><tr><th>Issue</th><th>Support</th><th>Approach</th></tr></thead><tbody>{s.rows.map((r: any, k: number) => <tr key={`${r.issue}-${n.updatedAt}`}><td>{r.issue}</td>
        <td><select aria-label={`Support ${r.issue}`} defaultValue={r.support} disabled={frozen} onChange={(e) => setRow(k, { support: e.currentTarget.value })}>{SUPPORT.map((x) => <option key={x}>{x}</option>)}</select></td>
        <td style={{ minWidth: 260 }}><textarea aria-label={`Approach ${r.issue}`} rows={2} style={{ width: '100%' }} defaultValue={r.approach} disabled={frozen} onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== r.approach) setRow(k, { approach: v }); }} /></td></tr>)}</tbody></table></div>
      {!s.validatedBy && !frozen && <div className="tx-actions" style={{ marginTop: 8 }}>{role === 'associate' ? <span className="tx-sub">{CA_ONLY}: validate the strategy.</span> : <button className="tx-btn tx-primary" onClick={() => act('strategy/validate')}>✓ Validate strategy</button>}</div>}
    </>}
  </div>;
}

/** WU-08 reconciliation worksheet. */
export function Reconciliation({ n, save }: { n: Notice; save: Save }) {
  const rows = n.reconcile, frozen = SUBMITTED.includes(n.status);
  const edit = (k: number, patch: any) => save(n.id, { reconcile: rows.map((r, i) => (i === k ? { ...r, ...patch } : r)) }).catch(() => {});
  return <div className="tx-panel" style={{ padding: 18 }} data-testid="recon"><h3 className="tx-h">Financial reconciliation</h3>
    <p className="tx-sub">Department's figure against the client's records. Enter the record figure and explanation; Helm recomputes the difference. Built by the investigation.</p>
    {rows.length ? <div className="tx-table-wrap"><table><thead><tr><th>Issue</th><th>Particular</th><th>Notice (A)</th><th>Records (B)</th><th>Difference</th><th>Result</th><th>Explanation</th></tr></thead><tbody>{rows.map((r, k) => r.issue ? <tr key={`${k}-${n.updatedAt}`}>
      <td>{r.issue}</td><td style={{ whiteSpace: 'normal' }}>{r.particular}<div className="tx-sub" style={{ fontSize: 10 }}>{r.sourceB}</div></td><td>{r.amountA ? `₹${r.amountA}` : '—'}</td>
      <td><input aria-label={`Record amount ${r.issue}`} defaultValue={r.amountB || ''} disabled={frozen} style={{ width: 100 }} onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v !== (r.amountB || '')) edit(k, { amountB: v || null }); }} /></td>
      <td>{r.difference ? `₹${r.difference}` : '—'}</td><td>{r.result}</td>
      <td style={{ minWidth: 200 }}><input aria-label={`Explanation ${r.issue}`} defaultValue={r.explanation || ''} disabled={frozen} placeholder={r.result?.startsWith('Unmatched') ? 'Required — explain the difference' : ''} style={{ width: '100%', ...(r.result?.startsWith('Unmatched') && !r.explanation ? { borderColor: '#b84c47' } : {}) }} onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v !== (r.explanation || '')) edit(k, { explanation: v }); }} /></td></tr>
      : <tr key={k}><td>—</td><td>{r.particular}</td><td>{r.amount}</td><td colSpan={4}>{r.result}</td></tr>)}</tbody></table></div> : <p className="tx-sub">No reconciliation yet — run the investigation (Issues tab).</p>}
  </div>;
}

/** WU-09 + G5: citations stay Unverified until a CA checks them on an official .gov.in / .nic.in source. */
export function Legal({ n, role, act, save, pack }: { n: Notice; role: string; act: Act; save: Save; pack: any }) {
  const [url, setUrl] = useState({} as Record<string, string>);
  const list = n.legal || [];
  return <div className="tx-panel tx-issue" data-testid="legal"><h4>Legal research {pack ? `· ${pack.act}` : ''}</h4>
    <p className="tx-sub">Only verified provisions are used in the reply. Verify each against the official text for the period.</p>
    {!list.length ? <p className="tx-sub">Run the investigation to list the provisions for this section.</p> : <ul className="tx-rules">{list.map((l: any) => <li key={l.id} className={l.status === 'Verified' ? 'tx-ok' : 'tx-bad'}><span>{l.status === 'Verified' ? '✓' : '?'}</span><div>
      <b>{l.provision} — {l.act}</b> <span className="tx-sub">({l.status}{l.origin === 'ca' ? ', added by CA' : ''})</span><small>{l.point}</small>
      {l.note && <small style={{ color: '#947348' }}>⚠ {l.note}</small>}
      {l.status === 'Verified' ? <small>Verified by {l.verifiedBy} {when(l.verifiedAt)} · {l.verifiedUrl}</small>
        : role === 'associate' ? <small>{CA_ONLY}: verify.</small>
        : <span style={{ display: 'flex', gap: 6, marginTop: 4 }}><input aria-label={`Official source for ${l.provision}`} placeholder={l.url || 'https://….gov.in/…'} value={url[l.id] || ''} onChange={(e) => { const v = e.currentTarget.value; setUrl((u) => ({ ...u, [l.id]: v })); }} style={{ flex: 1 }} /><button className="tx-btn" disabled={!url[l.id]} onClick={() => act(`legal/${l.id}/verify`, { url: url[l.id] })}>Verify</button></span>}
    </div></li>)}</ul>}
    {!SUBMITTED.includes(n.status) && <form style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), t = e.currentTarget;
      save(n.id, { legal: [...list, { issue: 'All', act: String(f.get('act')), provision: String(f.get('provision')), point: String(f.get('point')), source: 'Added by the consultant', url: '', status: 'Unverified' }] }).then(() => t.reset(), () => {}); }}>
      <input name="act" required placeholder="Act" aria-label="Act" defaultValue={pack?.act} /><input name="provision" required placeholder="Section / rule" aria-label="Provision" /><input name="point" required placeholder="What it says / why it applies" aria-label="Point" style={{ flex: 1 }} /><button className="tx-btn">＋ Add citation</button></form>}
    {pack && <><p style={{ marginTop: 12 }}>Rules every reply must meet:</p><ul className="tx-list">{pack.rules.map((r: any) => <li key={r.id}><b>{r.label}</b> — {r.fix}</li>)}</ul></>}
  </div>;
}

/** WU-13 validation report + WU-12 annexure index (under the rule check). */
export function Validation({ n }: { n: Notice }) {
  const v = n.draft?.validation; if (!v) return null;
  const groups = [...new Set(v.checks.map((c) => c.group))];
  return <div data-testid="validation"><h4 style={{ marginTop: 14 }}>Validation report · {v.ready ? 'ready for approval' : 'not ready'}</h4>
    {groups.map((g) => <div key={g}><div className="tx-eyebrow" style={{ marginTop: 6 }}>{g}</div><ul className="tx-rules">{v.checks.filter((c) => c.group === g).map((c) => <li key={c.id} className={c.ok ? 'tx-ok' : 'tx-bad'}><span>{c.ok ? '✓' : c.blocking ? '✕' : '!'}</span><div><b>{c.label}</b>{!c.ok && <small>{c.detail}{!c.blocking && ' (warning)'}</small>}</div></li>)}</ul></div>)}
    {!!n.annexures?.length && <><h4 style={{ marginTop: 14 }}>Annexure index</h4><ul className="tx-list" style={{ fontSize: 12 }}>{n.annexures.map((a: any) => <li key={a.letter}><b>Annexure {a.letter}</b>: {a.title} <span className="tx-sub">({a.issues.join(', ')}{a.checked ? '' : ' · not verified'})</span></li>)}</ul></>}
  </div>;
}

/** WU-14 CA decision loop: approve and lock, or give the AI a task (re-verify / redraft). Max 3 rounds. */
export function Approval({ n, role, act, busy: b0 }: { n: Notice; role: string; act: Act; busy: string }) {
  const busy = b0 || n.working || '';
  const [task, setTask] = useState(''); const [kind, setKind] = useState('redraft');
  const ready = draftReady(n), done = SUBMITTED.includes(n.status), rounds = n.rounds || 0;
  return <div className="tx-panel tx-issue" data-testid="approval"><h4>CA decision</h4>
    {n.loopFlag && !n.approval && <div className="tx-evidence" style={{ color: '#a3412c' }} role="alert">Three rounds without approval — Helm stops here. Finish the draft yourself (Response draft tab), then approve, with an exception if a check still fails.</div>}
    {n.approval ? <p>Version {n.approval.version} approved and locked by <b>{n.approval.by}</b> {when(n.approval.at)}{n.approval.exception && <> with recorded exception: <i>{n.approval.exception}</i></>}. Any edit to the draft or the case facts withdraws it.</p>
      : !n.draft ? <p>Generate the draft first — there is nothing to approve yet.</p>
      : <p>{ready ? `Version ${n.draft.version || 1} passes every rule and validation check. Approve it, or give Helm a task.` : 'The draft fails rule or validation checks. Give Helm a task, edit the draft yourself, or approve with a recorded exception.'} Round {rounds} of 3.</p>}
    {n.draft && !n.approval && !done && (role === 'associate' ? <p className="tx-sub">{CA_ONLY}: approve or return the draft.</p> : <>
      <div style={{ display: 'flex', gap: 12, fontSize: 12, margin: '6px 0' }}>{[['redraft', 'Redraft the document'], ['re-verify', 'Re-verify evidence, then redraft']].map(([k, l]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /> {l}</label>)}</div>
      <textarea className="tx-note" placeholder="Task for Helm, or the reason for an exception…" value={task} onChange={(e) => setTask(e.target.value)} aria-label="Task for the AI" />
      <div className="tx-actions">
        <button className="tx-btn tx-primary" disabled={!ready || !!busy} onClick={() => act('approve', {})}>✓ Approve &amp; lock</button>
        <button className="tx-btn" disabled={task.trim().length < 5 || rounds >= 3 || !!busy} onClick={() => act('return', { kind, task: task.trim() }).then((x) => x && setTask(''))}>{busy === 'return' ? 'Helm is working…' : '↩ Return to Helm'}</button>
        {!ready && <button className="tx-btn" disabled={task.trim().length < 10 || !!busy} onClick={() => act('approve', { exception: task.trim() })}>Approve with exception</button>}
      </div></>)}
    {!!n.chat?.length && <><h4 style={{ marginTop: 14 }}>Case chat</h4><div data-testid="case-chat">{n.chat.map((m: any, k: number) => <div key={k} className="tx-panel" style={{ padding: 8, margin: '6px 0', background: m.who === 'AI' ? '#f4f7f5' : undefined }}><b style={{ fontSize: 11 }}>{m.who === 'AI' ? 'Helm' : m.name}</b> <span className="tx-sub" style={{ fontSize: 10 }}>{when(m.at)}{m.v ? ` · v${m.v}` : ''}</span><div style={{ fontSize: 12 }}>{m.text}</div></div>)}</div></>}
    {!!n.versions?.length && <><h4 style={{ marginTop: 14 }}>Versions</h4><ul className="tx-rules" data-testid="versions">{[...n.versions].reverse().map((v: any) => <li key={v.v} className={v.decision?.kind === 'approved' ? 'tx-ok' : v.decision ? 'tx-bad' : ''}><span>v{v.v}</span><div><b>{v.source}</b>
      <small>{when(v.at)}{v.changed ? ` · +${v.changed.added} / −${v.changed.removed} lines` : ''} · {v.checksOk && v.ready ? 'all checks pass' : 'checks failing'}{v.task ? ` · task: ${v.task.text}` : ''}{v.decision ? ` · ${v.decision.kind} by ${v.decision.by}${v.decision.reason ? `: ${v.decision.reason}` : ''}` : ''}</small></div></li>)}</ul></>}
  </div>;
}

const OUTCOMES = SUBMITTED.slice(1);
/** WU-15 submission package + acknowledgement, WU-16 follow-up and closure. */
export function Submission({ n, role, act, onFollowUpNotice, toast }: { n: Notice; role: string; act: Act; onFollowUpNotice: () => void; toast: (m: string) => void }) {
  const [cl, setCl] = useState(null as any);
  useEffect(() => { api.get(`/v1/tax/notices/${n.id}/submission/checklist`).then(setCl, () => setCl(null)); }, [n.id, n.updatedAt]);
  const sub = n.submission, ca = role !== 'associate', blocked = cl?.checklist.some((c: any) => c.blocking && !c.ok);
  return <div className="tx-panel tx-issue" data-testid="submission"><h4>Submission</h4>
    {!sub && cl && <ul className="tx-rules">{cl.checklist.map((c: any) => <li key={c.id} className={c.ok ? 'tx-ok' : c.blocking ? 'tx-bad' : ''}><span>{c.ok ? '✓' : c.blocking ? '✕' : '!'}</span><div><b>{c.label}</b>{c.detail && <small>{c.detail}</small>}</div></li>)}</ul>}
    {!sub && cl?.package && <button className="tx-btn" onClick={() => navigator.clipboard?.writeText(`${cl.package.text}\n\nAnnexures:\n${cl.package.annexures.map((a: any) => `Annexure ${a.letter}: ${a.title}`).join('\n')}`).then(() => toast('Approved reply and annexure list copied'), () => toast('Copy failed'))}>Copy approved reply + annexure list</button>}
    {!sub && n.status === 'Approved' && (ca ? <form style={{ display: 'grid', gap: 6, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act('submission', { ackNumber: String(f.get('ack')).trim(), submittedOn: String(f.get('on')), portal: String(f.get('portal')).trim() }); }}>
      <label style={{ fontSize: 12 }}>Acknowledgement number<input name="ack" required minLength={3} aria-label="Acknowledgement number" /></label>
      <label style={{ fontSize: 12 }}>Submitted on<input name="on" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} aria-label="Submitted on" /></label>
      <label style={{ fontSize: 12 }}>Portal<input name="portal" required defaultValue={n.dept === 'GST' ? 'GST portal' : 'Income-tax e-filing portal'} aria-label="Portal" /></label>
      <button className="tx-btn tx-primary" disabled={blocked}>Record submission</button></form> : <p className="tx-sub">{CA_ONLY}: record the submission.</p>)}
    {!sub && n.status === 'Approved' && ca && <form style={{ display: 'flex', gap: 6, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); const t = e.currentTarget; act('submission/failed', { reason: String(new FormData(t).get('reason')).trim() }).then((x) => x && t.reset()); }}><input name="reason" required maxLength={500} aria-label="Why the submission failed" placeholder="Portal down, upload refused…" style={{ flex: 1 }} /><button className="tx-btn">Record failed attempt</button></form>}
    {sub && <p>Submitted on <b>{sub.portal}</b> on {sub.submittedOn} by {sub.by} — acknowledgement <b>{sub.ackNumber}</b> (version {sub.version}). The submitted text and {sub.annexures.filter((a: any) => a.sha256).length} annexure fingerprint(s) are kept with the case.</p>}
    <div className="tx-evidence" style={{ marginTop: 10 }}>Helm never logs in to or files on the portal. The authorised person submits the approved version.</div>
    {sub && <><h4 style={{ marginTop: 14 }}>Follow-up</h4>
      <ul className="tx-rules">{(n.followups || []).map((f: any, k: number) => <li key={k} className="tx-ok"><span>•</span><div><b>{f.outcome}</b><small>{[f.deadline && `next date ${f.deadline}`, f.demand && `demand ₹${f.demand}`, f.note, `${f.by} · ${when(f.at)}`].filter(Boolean).join(' · ')}</small></div></li>)}</ul>
      {n.status !== 'Closed' && <form style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), t = e.currentTarget;
        act('followups', Object.fromEntries([...f.entries()].filter(([, v]) => String(v).trim()))).then((x) => x && t.reset()); }}>
        <select name="outcome" aria-label="Outcome">{OUTCOMES.map((o) => <option key={o}>{o}</option>)}</select><input name="deadline" type="date" aria-label="Next date" title="Hearing / new due date" /><input name="demand" placeholder="Demand ₹" aria-label="Demand" style={{ width: 100 }} /><input name="note" placeholder="Note" aria-label="Follow-up note" style={{ flex: 1 }} /><button className="tx-btn">Record</button></form>}
      <div className="tx-actions" style={{ marginTop: 8 }}><button className="tx-btn" onClick={onFollowUpNotice}>＋ Register follow-up notice</button></div></>}
    {(n.linkedTo || !!n.related?.length) && <div className="tx-evidence" style={{ marginTop: 10 }}>{n.linkedTo && <>Follow-up to {n.linkedTo.ref}. </>}{n.related?.map((r: any) => <span key={r.id}>Follow-up notice: {r.ref} (section {r.section}). </span>)}</div>}
  </div>;
}

/** G4: firm owner adds CAs and associates by email. */
export function Team({ onClose, toast }: { onClose: () => void; toast: (m: string) => void }) {
  const [f, setF] = useState(null as any);
  const load = () => api.get('/v1/tax/firm').then(setF, (e: any) => toast(e?.message || String(e)));
  useEffect(() => { load(); }, []);
  const owner = f?.role === 'owner';
  return <div className="tx-overlay tx-show" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="tx-modal" role="dialog" aria-label="Team and roles"><h3>Team &amp; roles</h3>
    <p>Owner and CAs approve, return, verify law and record submissions. Associates prepare cases.</p>
    {f && <ul className="tx-list" style={{ fontSize: 12 }}><li><b>{f.owner?.name || f.owner?.email}</b> — owner</li>{f.members.map((m: any) => <li key={m.email}>{m.email} — {m.role === 'ca' ? 'CA' : 'associate'} {owner && <button className="tx-textlink" onClick={() => api.delete(`/v1/tax/firm/members/${encodeURIComponent(m.email)}`).then(load, (e: any) => toast(e?.message))}>Remove</button>}</li>)}</ul>}
    {owner ? <form style={{ display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), t = e.currentTarget; api.post('/v1/tax/firm/members', { email: String(d.get('email')).trim(), role: d.get('role') }).then(() => { t.reset(); load(); toast('Member added — they see the firm\'s cases when they sign in'); }, (er: any) => toast(er?.message || String(er))); }}>
      <input name="email" type="email" required placeholder="colleague@firm.in" aria-label="Member email" style={{ flex: 1 }} /><select name="role" aria-label="Role"><option value="associate">Associate</option><option value="ca">CA</option></select><button className="tx-btn tx-primary">Add</button></form>
      : f && <p className="tx-sub">You are a{f.role === 'ca' ? ' CA' : 'n associate'} in this firm. Only the owner manages members.</p>}
    <div className="tx-modal-actions"><button className="tx-btn" onClick={onClose}>Close</button></div></div></div>;
}

/** "Ask AI" chat dock on every case: Helm runs preparation steps on request and says what is next. Same thread as the case chat. */
export function Assistant({ n, onNotice, toast }: { n: Notice; onNotice: (x: Notice) => void; toast: (m: string) => void }) {
  const [open, setOpen] = useState(false); const [msg, setMsg] = useState(''); const [wait, setWait] = useState(false);
  const box = useRef(null as HTMLDivElement | null);
  const [dockSize, setDockSize] = useState(() => { try { const v = JSON.parse(localStorage.getItem('helm.taxDock.size') || ''); const w = Number(v?.w), h = Number(v?.h); return { w: Number.isFinite(w) ? Math.min(1400, Math.max(360, w)) : 520, h: Number.isFinite(h) ? Math.min(1100, Math.max(420, h)) : 760 }; } catch { return { w: 520, h: 760 }; } });
  useEffect(() => { try { localStorage.setItem('helm.taxDock.size', JSON.stringify(dockSize)); } catch {} }, [dockSize]);
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [open, n.chat?.length, wait]);
  const dockResize = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const startX = e.clientX, startY = e.clientY, startW = dockSize.w, startH = dockSize.h;
    const onMove = (ev: MouseEvent) => { const maxW = Math.max(360, window.innerWidth - 24); const maxH = Math.max(420, window.innerHeight - 110); setDockSize({ w: Math.min(maxW, Math.max(360, startW + (startX - ev.clientX))), h: Math.min(maxH, Math.max(420, startH + (startY - ev.clientY))) }); };
    const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const send = async (text: string) => {
    if (!text.trim() || wait) return; setWait(true); setMsg('');
    try { onNotice(((await api.post(`/v1/tax/notices/${n.id}/assistant`, { message: text.trim() })) as { notice: Notice }).notice); }
    catch (e: any) { toast(e?.message || String(e)); setMsg(text); } finally { setWait(false); }
  };
  return <>
    <button className={'ai-fab' + (open ? ' open' : '')} onClick={() => setOpen((v) => !v)} aria-label={open ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={open}>
      <span className="ai-fab-ico">{open ? '\u00d7' : '\u2726'}</span>{!open && <span className="ai-fab-tag">Ask AI</span>}</button>
    {open && <div className="ai-dock" role="dialog" aria-label="AI assistant" style={{ width: `min(${dockSize.w}px, calc(100vw - 24px))`, height: `min(${dockSize.h}px, calc(100vh - 120px))` }}>
      <div className="ai-dock-resize" title="Drag to resize" onMouseDown={dockResize} />
      <div className="ai-dock-head"><div className="ai-dock-id"><span className="ai-dock-avatar">{'\u2726'}</span><div><b>Helm Assistant</b><small>{n.ref || n.client} \u00b7 evidence, investigation, drafting</small></div></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="ai-dock-mini" onClick={() => setDockSize({ w: 560, h: 760 })} title="Reset size" aria-label="Reset size">{'\u2922'}</button>
          <button className="ai-dock-mini" onClick={() => setOpen(false)} title="Close" aria-label="Close assistant">{'\u00d7'}</button>
        </div></div>
      <div className="ai-dock-msgs" ref={box} data-testid="assistant-thread">
        {!n.chat?.length && <div className="ai-dock-msg ai">Ready to help with {n.client}. Ask me to find evidence, investigate, draft the reply, or what's next. Approval, legal verification and submission stay with you.</div>}
        {(n.chat || []).map((m: any, k: number) => <div key={k} className={'ai-dock-msg ' + (m.who === 'AI' ? 'ai' : 'me')}>{bold(m.text)}<small>{m.who === 'AI' ? 'Helm' : m.name} \u00b7 {when(m.at)}</small></div>)}
        {wait && <div className="ai-dock-msg ai">Working on it{'\u2026'}</div>}
      </div>
      <div className="ai-dock-suggest">{["What's next?", 'Find evidence', 'Investigate', 'Draft the reply', 'Do everything'].map((q) => <button key={q} disabled={wait} onClick={() => send(q)}>{q}</button>)}</div>
      <div className="ai-dock-compose"><textarea rows={3} placeholder="Ask Helm about this case..." aria-label="Message to Helm" value={msg} disabled={wait} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(msg); } }} />
        <button className="ai-dock-send" aria-label="Send" onClick={() => send(msg)} disabled={wait || !msg.trim()}>{wait ? '\u2026' : '\u2191'}</button></div>
    </div>}
  </>;
}
