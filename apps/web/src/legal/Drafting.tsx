// @ts-nocheck
// Drafting: built from approved facts and verified authorities, approved by the lawyer.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { B, Empty, Form, Item, Load, Modal, Notice, PageHead, Panel, Tag, fmtWhen, given, label, useAct, useApp, useLegal, useLoad, useMatterOptions } from './kit';

export function DraftingPage() { return <><PageHead eyebrow="Legal practice" title="Drafting" sub="Notices, petitions and hearing notes from approved facts and verified sources." /><DraftsPanel /></>; }

export function DraftsPanel({ matterId }: { matterId?: string }) {
  const { route, go, notify } = useLegal(); const inMatter = matterId || route.matterId; const list = useLoad(`/v1/legal/drafts${matterId ? `?matterId=${matterId}` : ''}`); const [add, setAdd] = useState(route.new === '1'); const matters = useMatterOptions(); const open = (id: string) => go({ ...route, new: '', draftId: id }, true);
  if (route.draftId) return <Editor key={route.draftId} id={route.draftId} back={() => { open(''); list.reload(); }} />;
  return <Load of={list}>{(d) => <><Panel title="Drafts" actions={<B kind="primary" onClick={() => setAdd(true)}>+ New draft</B>}>{d.drafts.length ? d.drafts.map((x: any) => <Item key={x.id} icon="¶" title={x.title} sub={[!matterId && x.matter, `Version ${x.version}`, `changed ${fmtWhen(x.updatedAt)}`].filter(Boolean).join(' · ')} onClick={() => open(x.id)}><Tag s={x.status}>{x.status === 'draft' ? 'Draft' : undefined}</Tag></Item>) : <Empty title="No drafts yet">Approve the case history and verify your authorities first. A draft uses only those.</Empty>}</Panel>
    {add && <Modal title="New draft" sub="Built from the approved case history, evidence register and verified authorities." onClose={() => setAdd(false)}>{matters.length ? <Form initial={{ matterId: inMatter || matters[0][0] }} fields={[...(matterId ? [] : [{ name: 'matterId', label: 'Matter', required: true, options: matters }]), { name: 'draftType', label: 'Kind of document', required: true, options: d.types.map((t: any) => [t.key, t.name]) }, { name: 'title', label: 'Title' }, { name: 'instructions', label: 'Instructions', type: 'textarea', placeholder: 'Reply period of 15 days; keep the tone firm but open to settlement.' }]} submit="Create draft" onCancel={() => setAdd(false)} onSubmit={async (v) => { const r = await api.post('/v1/legal/drafts', given({ ...v, matterId: matterId || v.matterId })); setAdd(false); notify('Draft created. Read it in full before you approve it.'); open(r.draft.id); }} /> : <Empty title="Open a matter first" action="Open My cases" onAction={() => go({ page: 'matters', new: '1' })} />}</Modal>}</>}</Load>;
}

function Editor({ id, back }: { id: string; back: () => void }) {
  const load = useLoad(`/v1/legal/drafts/${id}`); const d = load.data?.draft; const { openPage, notify } = useLegal(); const { act, busy } = useAct(); const store = useApp(); const [text, setText] = useState<string | null>(null); const [title, setTitle] = useState<string | null>(null); const [old, setOld] = useState<any>(null);
  const content = text ?? d?.content ?? ''; const name = title ?? d?.title ?? ''; const dirty = !!d && (content !== d.content || name !== d.title);
  useEffect(() => { if (!dirty) return; const warn = (e: any) => { e.preventDefault(); }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const patch = (body: any, msg: string) => act('save', () => api.patch(`/v1/legal/drafts/${id}`, { version: d.version, ...body }), msg).then((r) => { if (r) { setText(null); setTitle(null); load.reload(); } return r; });
  return <Load of={load}>{() => <><p><button type="button" className="lg-link" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) back(); }}>← All drafts</button></p>
    {d.status === 'approved' && !dirty && <Notice tone="good">You approved version {d.version} on {fmtWhen(d.approvedAt)}. Changing the text sends it back to review.</Notice>}
    {d.warnings.map((w: string) => <Notice key={w} tone="warn">{w}</Notice>)}
    <div className="lg-editor"><Panel><input className="lg-title-input" aria-label="Draft title" value={name} onChange={(e) => setTitle(e.target.value)} /><textarea aria-label="Draft text" value={content} onChange={(e) => setText(e.target.value)} spellCheck /></Panel>
      <div><Panel title="Status"><div className="lg-row"><Tag s={d.status}>{d.status === 'draft' ? 'Draft' : undefined}</Tag><Tag>Version {d.version}</Tag><Tag>{d.generatedBy === 'ai' ? 'Written with AI' : 'From outline'}</Tag></div><p className="lg-muted">Uses case history version {d.historyVersion}.</p>
        <div className="lg-stack"><B kind="primary" disabled={!dirty || !name.trim()} busy={busy === 'save'} onClick={() => patch({ content, title: name }, 'Saved.')}>{dirty ? 'Save changes' : 'Saved'}</B>
          {d.status !== 'approved' && <B disabled={dirty} busy={busy === 'ok'} onClick={() => act('ok', () => api.post(`/v1/legal/drafts/${id}/approve`, { version: d.version }), 'Approved by you.').then(load.reload)}>I have read it: approve</B>}
          {d.status === 'draft' && <B disabled={dirty} onClick={() => patch({ status: 'review' }, 'Marked as in review.')}>Mark as in review</B>}
          <a className="lg-btn secondary" href={`/v1/legal/drafts/${id}/export`}>Download for Word</a>
          {d.status === 'approved' && <B disabled={dirty} onClick={() => store.open({ type: 'email', draft: { subject: d.title, body: d.content } })}>Send by email…</B>}</div>{dirty && <small className="lg-muted">Save before approving or sending.</small>}</Panel>
        <Panel title="Sources used">{d.citations.length ? d.citations.map((c: any, i: number) => <Item key={i} title={c.label} sub={c.kind === 'authority' ? 'Verified authority' : 'Fact from the case history'} onClick={(c.sourceId || c.documentId) && c.page ? () => openPage(c) : undefined} />) : <p className="lg-muted">No sources are linked.</p>}</Panel>
        {d.revisions.length > 0 && <Panel title="Earlier versions">{[...d.revisions].reverse().map((r: any) => <Item key={r.version} title={`Version ${r.version}`} sub={[label(r.status), fmtWhen(r.at || r.savedAt)].filter(Boolean).join(' · ')} onClick={() => setOld(r)} />)}</Panel>}</div></div>
    {old && <Modal title={`Version ${old.version}`} wide onClose={() => setOld(null)}><div className="lg-page-text">{old.content}</div><div className="lg-actions"><B onClick={() => { setText(old.content); setOld(null); notify('Put into the editor. Save to keep it.'); }}>Bring this text back</B></div></Modal>}</>}</Load>;
}
