// @ts-nocheck
// Case history: approved, versioned chronology. Proposals change nothing until the lawyer approves them.
import { useState } from 'react';
import { api } from '../api';
import { B, Empty, Form, Load, MatterPick, Modal, Notice, PageHead, Panel, Quote, Tabs, Tag, canOpen, count, edited, fmtDay, fmtWhen, label, useAct, useLegal, useLoad, type FieldDef } from './kit';

const TYPES: [string, string][] = ['agreement', 'notice', 'filing', 'hearing', 'order', 'payment', 'correspondence', 'incident', 'legal_update', 'other'].map((x) => [x, label(x)]);
const FACTS: [string, string][] = [['alleged', 'Alleged'], ['verified', 'Verified'], ['admitted', 'Admitted'], ['disputed', 'Disputed']];
const fields = (e: any): FieldDef[] => [{ name: 'title', label: 'What happened', required: true }, { name: 'eventDate', label: 'Date', type: 'date', half: true }, { name: 'factStatus', label: 'Status of this fact', required: true, half: true, options: FACTS },
  { name: 'eventType', label: 'Type', required: true, options: !e?.eventType || TYPES.some(([k]) => k === e.eventType) ? TYPES : [[e.eventType, label(e.eventType)], ...TYPES] }, { name: 'description', label: 'Details', type: 'textarea' }];
const pick = (v: any) => edited({ title: v.title, eventDate: v.eventDate, factStatus: v.factStatus, eventType: v.eventType, description: v.description }, ['eventDate']);

export function HistoryPage() {
  const { route, go } = useLegal(); const id = route.matterId; const docs = useLoad(id ? `/v1/legal/matters/${id}/documents` : null);
  return <><PageHead eyebrow="Legal practice" title="Case history" sub="A dated, source-linked chronology. Every approved version is kept."><MatterPick value={id} onChange={(m) => go({ page: 'history', matterId: m }, true)} /></PageHead>
    {id ? <Load of={docs}>{(d) => <HistoryPanel key={id} matterId={id} documents={d.documents} />}</Load> : <Empty title="Choose a matter to see its history">The history of one matter is never mixed with another.</Empty>}</>;
}

export function HistoryPanel({ matterId, documents, onChange }: { matterId: string; documents: any[]; onChange?: () => void }) {
  const base = `/v1/legal/matters/${matterId}`; const { notify, openPage } = useLegal(); const line = useLoad(`${base}/timeline`); const open = useLoad(`${base}/timeline/proposed`); const [view, setView] = useState('timeline'); const [form, setForm] = useState<any>(null);
  const reload = () => { line.reload(); open.reload(); onChange?.(); };
  const n = open.data?.changes.length || 0;
  const propose = async (v: any) => {
    const event = { ...pick(v), ...(form.changeType === 'add' ? { documentId: v.documentId || null, page: v.documentId ? Number(v.page) || 1 : null, quote: v.quote || '' } : {}) };
    await api.post(`${base}/timeline/propose`, form.changeType === 'delete' ? { changeType: 'delete', eventId: form.event.id, reason: v.reason } : { changeType: form.changeType, eventId: form.event?.id, event, reason: v.reason });
    setForm(null); reload(); setView('review'); notify('Added to the review list. Approve it to publish a new version.');
  };
  return <><Tabs name="Case history views" tabs={[['timeline', 'Approved history'], ['review', 'To review', n], ['versions', 'Versions']]} value={view} onChange={setView} />
    {view === 'timeline' && <><Load of={line}>{(d) => <Panel title={d.version ? `Version ${d.version}` : 'No approved version yet'} actions={<B onClick={() => setForm({ changeType: 'add' })}>+ Add event</B>}>
      {d.latest && <p className="lg-muted">Approved {fmtWhen(d.latest.approvedAt)}{d.latest.approvedBy ? ` by ${d.latest.approvedBy}` : ''}. {d.latest.summary}</p>}
      {n > 0 && <Notice tone="warn" action="Review now" onAction={() => setView('review')}>{count(n, 'proposed change')} not in this version.</Notice>}
      {d.events.length ? <ol className="lg-timeline">{d.events.map((e: any) => <li key={e.id}><time>{fmtDay(e.eventDate)}</time><div><h3>{e.title}</h3>{e.description && e.description !== e.title && <p>{e.description}</p>}<div className="lg-row"><Tag s={e.factStatus} /><Tag>{label(e.eventType)}</Tag><B onClick={() => setForm({ changeType: 'update', event: e })}>Edit</B><B onClick={() => setForm({ changeType: 'delete', event: e })}>Remove</B></div>
        {e.document ? <Quote from={`${e.document}, p. ${e.page}`} onOpen={() => openPage(e)}>{e.quote || 'No quote recorded'}</Quote> : <p className="lg-bad">No document supports this event.</p>}</div></li>)}</ol>
        : <Empty title="Nothing approved yet" action={n ? 'Review proposed events' : '+ Add event'} onAction={() => n ? setView('review') : setForm({ changeType: 'add' })}>{n ? 'HelmUI found events in your documents. Check each one before it becomes history.' : 'Upload documents to this matter, or add the first event yourself.'}</Empty>}</Panel>}</Load></>}
    {view === 'review' && <Load of={line}>{(tl) => <Load of={open}>{(d) => <Review key={d.changes.map((c: any) => c.id).join()} changes={d.changes} version={tl.version} documents={documents} base={base} done={() => { reload(); }} />}</Load>}</Load>}
    {view === 'versions' && <Versions base={base} />}
    {form && <Modal title={{ add: 'Propose an event', update: 'Propose a change', delete: 'Propose removing this event' }[form.changeType]} sub="The approved history changes only after you approve it in the review list." onClose={() => setForm(null)}>
      {form.changeType === 'delete' && <p>{fmtDay(form.event.eventDate)}: <b>{form.event.title}</b>. Earlier versions keep it.</p>}
      <Form initial={form.event || { eventType: 'other', factStatus: 'alleged' }} submit="Add to review" onCancel={() => setForm(null)} onSubmit={propose}
        fields={[...(form.changeType === 'delete' ? [] : fields(form.event)), ...(form.changeType === 'add' && documents.length ? [{ name: 'documentId', label: 'Supporting document', options: documents.map((x) => [x.id, x.title]), half: true }, { name: 'page', label: 'Page', type: 'number', half: true }, { name: 'quote', label: 'Exact words on that page', type: 'textarea', hint: 'Checked against the page when you save.' }] as FieldDef[] : []), { name: 'reason', label: 'Reason for the change' }]} /></Modal>}</>;
}

function Review({ changes, version, documents, base, done }: { changes: any[]; version: number; documents: any[]; base: string; done: () => void }) {
  const [on, setOn] = useState<Set<string>>(() => new Set(changes.filter((c) => !c.conflicts.length).map((c) => c.id))); const [edits, setEdits] = useState<any>({}); const [edit, setEdit] = useState<any>(null); const { act, busy } = useAct(); const { openPage } = useLegal();
  if (!changes.length) return <Panel><Empty title="Nothing to review">New documents and legal updates add their proposals here.</Empty></Panel>;
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const decide = (kind: 'approve' | 'reject') => act(kind, () => api.post(`${base}/timeline/approve`, { baseVersion: version, approve: kind === 'approve' ? changes.filter((c) => on.has(c.id)).map((c) => ({ id: c.id, ...(edits[c.id] ? { event: edits[c.id] } : {}) })) : [], reject: kind === 'reject' ? [...on] : [] }), (r) => kind === 'approve' ? `Version ${r.version} published with ${count(r.approved, 'change')}.` : `${count(r.rejected, 'change')} rejected.`).then((r) => { if (r) done(); });
  return <Panel title={`${count(changes.length, 'proposed change')}`} actions={<><B onClick={() => setOn(new Set(on.size === changes.length ? [] : changes.map((c) => c.id)))}>{on.size === changes.length ? 'Select none' : 'Select all'}</B><B disabled={!on.size} busy={!!busy} onClick={() => decide('reject')}>Reject {on.size || ''}</B><B kind="primary" disabled={!on.size} busy={!!busy} onClick={() => decide('approve')}>Approve {on.size || ''} as version {version + 1}</B></>}>
    <p className="lg-muted">Changes that conflict with the approved history start unselected.</p>
    {changes.map((c) => { const a = { ...(c.after || c.before), ...(edits[c.id] || {}) }; const doc = documents.find((d) => d.id === c.documentId)?.title;
      return <div className="lg-change" key={c.id}><input type="checkbox" checked={on.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${a.title}`} /><div>
        <div className="lg-row"><Tag>{{ add: 'New event', update: 'Change', delete: 'Remove' }[c.changeType]}</Tag><Tag s={a.factStatus} />{edits[c.id] && <Tag>Edited by you</Tag>}<span className="lg-muted">{c.reason}</span></div>
        <h3>{fmtDay(a.eventDate)}: {a.title}</h3>{c.before && c.changeType === 'update' && <p className="lg-was">Now: {fmtDay(c.before.eventDate)}: {c.before.title}</p>}
        {c.conflicts.map((x: any, i: number) => <Notice key={i} tone="bad">{x.message}</Notice>)}
        {c.quote && <Quote from={`${doc || 'Document'}, p. ${c.page}`} onOpen={canOpen(c) ? () => openPage(c) : undefined}>{c.quote}</Quote>}
        {c.changeType !== 'delete' && <B onClick={() => setEdit({ id: c.id, a })}>Edit before approving</B>}</div></div>; })}
    {edit && <Modal title="Edit before approving" onClose={() => setEdit(null)}><Form fields={fields(edit.a)} initial={edit.a} submit="Keep edit" onCancel={() => setEdit(null)} onSubmit={async (v) => { setEdits({ ...edits, [edit.id]: pick(v) }); setOn(new Set([...on, edit.id])); setEdit(null); }} /></Modal>}</Panel>;
}

function Versions({ base }: { base: string }) {
  const load = useLoad(`${base}/history/versions`); const [open, setOpen] = useState('');
  return <Load of={load}>{(d) => <Panel title="Every approved version">{d.versions.length ? d.versions.map((v: any) => <details key={v.id} className="lg-version" open={open === v.id} onToggle={(e: any) => e.target.open && setOpen(v.id)}><summary><b>Version {v.version}</b> {v.summary} <span className="lg-muted">{fmtWhen(v.approvedAt)}{v.approvedBy ? ` · ${v.approvedBy}` : ''}</span></summary>
    <h3>What changed</h3><ul className="lg-ul">{v.diff.map((x: any, i: number) => <li key={i}><Tag>{{ add: 'Added', update: 'Changed', delete: 'Removed' }[x.changeType]}</Tag> {fmtDay((x.after || x.before)?.eventDate)}: {(x.after || x.before)?.title}{x.changeType === 'update' && x.before && <span className="lg-was"> was {fmtDay(x.before.eventDate)}: {x.before.title}</span>}</li>)}</ul>
    <h3>The full history in this version</h3><ol className="lg-ol">{v.snapshot.map((e: any) => <li key={e.id}>{fmtDay(e.eventDate)}: {e.title} <Tag s={e.factStatus} /></li>)}</ol></details>) : <Empty title="No versions yet">Approve proposed events to publish version 1.</Empty>}</Panel>}</Load>;
}
