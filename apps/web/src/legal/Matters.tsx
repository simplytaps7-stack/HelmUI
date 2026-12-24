// @ts-nocheck
// My Cases: matters, clients, and everything filed under one matter.
import { useState } from 'react';
import { api } from '../api';
import { B, Confirm, DropZone, Empty, Form, Item, Load, Modal, Notice, PageHead, Panel, Quote, Tabs, Tag, canOpen, count, edited, fmtDay, fmtWhen, given, label, uploadFile, useAct, useLegal, useLoad, type FieldDef } from './kit';
import { HistoryPanel } from './History';
import { EvidencePanel } from './Evidence';
import { ResearchPanel } from './Research';
import { DraftsPanel } from './Drafting';
import { DatesPanel } from './Calendar';

const STATUS: [string, string][] = [['active', 'Active'], ['on_hold', 'On hold'], ['closed', 'Closed'], ['archived', 'Archived']];
const MATTER_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Matter name', required: true, placeholder: 'Sharma v. Verma Developers' },
  { name: 'matterType', label: 'Type of matter', required: true, half: true, options: ['general', 'civil', 'criminal', 'constitutional', 'property', 'corporate', 'family', 'tax', 'labour', 'consumer', 'arbitration', 'contract'].map((x) => [x, label(x)]) },
  { name: 'status', label: 'Status', required: true, half: true, options: STATUS },
  { name: 'court', label: 'Court or forum', half: true, placeholder: 'High Court of Karnataka' }, { name: 'caseNumber', label: 'Case number', half: true },
  { name: 'jurisdiction', label: 'Jurisdiction', half: true, placeholder: 'Karnataka, India' }, { name: 'stage', label: 'Stage', half: true, placeholder: 'Evidence' },
  { name: 'openedOn', label: 'Opened on', type: 'date', half: true }, { name: 'assignedTo', label: 'Advocate in charge', half: true },
  { name: 'confidentiality', label: 'Confidentiality', required: true, half: true, options: [['confidential', 'Confidential'], ['privileged', 'Privileged'], ['standard', 'Standard']] },
  { name: 'parties', label: 'Parties', type: 'textarea', hint: 'One per line, for example: Asha Sharma (petitioner)' },
  { name: 'issues', label: 'Issues', type: 'textarea', hint: 'One per line' },
  { name: 'summary', label: 'Summary', type: 'textarea', rows: 4 },
];
const lines = (s: string) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const toParty = (s: string) => { const m = /^(.*?)\s*\(([^()]*)\)$/.exec(s); return m ? { name: m[1], role: m[2] } : { name: s, role: '' }; };
const toBody = (v: any) => ({ ...v, parties: lines(v.parties).map(toParty), issues: lines(v.issues) });
const toForm = (m: any) => ({ ...m, parties: m.parties.map((p: any) => p.role ? `${p.name} (${p.role})` : p.name).join('\n'), issues: m.issues.join('\n') });
const CLIENT_FIELDS: FieldDef[] = [{ name: 'name', label: 'Client name', required: true }, { name: 'organisation', label: 'Organisation' }, { name: 'email', label: 'Email', type: 'email', half: true }, { name: 'phone', label: 'Phone', type: 'tel', half: true }, { name: 'notes', label: 'Notes', type: 'textarea' }];
const who = (c: any) => c.matter ? `${c.name} (${c.role}) in ${c.matter}` : `${c.name} (existing client)`;
const Conflicts = ({ list }: { list: any[] }) => <Notice tone="warn">Possible conflict of interest: {list.map(who).join(', ')}. Check before you act for this client.</Notice>;

export function MattersPage() {
  const { route, go, notify } = useLegal(); const [q, setQ] = useState(''); const [status, setStatus] = useState('active'); const [add, setAdd] = useState(route.new === '1'); const tab = route.tab === 'clients' ? 'clients' : 'matters';
  const list = useLoad(`/v1/legal/matters?${new URLSearchParams(given({ q, status: status === 'all' ? '' : status }) as any)}`); const clients = useLoad('/v1/legal/clients');
  const create = async (v: any) => { const r = await api.post('/v1/legal/matters', given(toBody(v))); setAdd(false); notify(r.conflicts?.length ? `Matter opened. Possible conflict: ${r.conflicts.map(who).join(', ')}` : 'Matter opened.'); go({ page: 'matter', matterId: r.matter.id }); };
  return <><PageHead eyebrow="Legal practice" title="My cases" sub="Each matter keeps its own documents, history, evidence and drafts."><B kind="primary" onClick={() => setAdd(true)}>+ New matter</B></PageHead>
    <Tabs name="Cases or clients" tabs={[['matters', 'Matters'], ['clients', 'Clients', clients.data?.clients.length]]} value={tab} onChange={(t) => go({ page: 'matters', tab: t === 'clients' ? t : '' }, true)} />
    {tab === 'clients' ? <ClientsPanel of={clients} /> : <>
      <div className="lg-toolbar"><input type="search" aria-label="Search matters" placeholder="Search by name, party, court or number" value={q} onChange={(e) => setQ(e.target.value)} /><Tabs name="Status" tabs={[['active', 'Active'], ['on_hold', 'On hold'], ['closed', 'Closed'], ['all', 'All']]} value={status} onChange={setStatus} /></div>
      <Load of={list}>{(d) => d.matters.length ? <div className="lg-table-wrap"><table className="lg-table"><thead><tr><th>Matter</th><th>Court</th><th>Next date</th><th>Documents</th><th>Status</th></tr></thead><tbody>{d.matters.map((m: any) => <tr key={m.id}><td><button className="lg-item-title" onClick={() => go({ page: 'matter', matterId: m.id })}>{m.title}</button><p>{[m.caseNumber, label(m.matterType)].filter(Boolean).join(' · ')}</p></td><td>{m.court || '—'}</td><td>{m.nextDeadline ? fmtDay(m.nextDeadline) : '—'}</td><td>{m.documentCount}</td><td><Tag s={m.status} /> {m.proposedChanges > 0 && <Tag s="proposed">{count(m.proposedChanges, 'change')} to review</Tag>}</td></tr>)}</tbody></table></div>
        : <Empty title={q || status !== 'active' ? 'No matter matches this' : 'Open your first matter'} action="+ New matter" onAction={() => setAdd(true)}>{q || status !== 'active' ? 'Try another word or status.' : 'Add its documents and HelmUI proposes the case history from them.'}</Empty>}</Load></>}
    {add && <Modal title="New matter" sub="You can change everything later." onClose={() => setAdd(false)}><Form fields={[...MATTER_FIELDS, { name: 'clientId', label: 'Client', options: (clients.data?.clients || []).map((c: any) => [c.id, c.name]) }]} submit="Open matter" onSubmit={create} onCancel={() => setAdd(false)} /></Modal>}</>;
}

function ClientsPanel({ of }: { of: any }) {
  const [edit, setEdit] = useState<any>(null); const [check, setCheck] = useState(''); const [found, setFound] = useState<any[] | null>(null); const { act, busy } = useAct(); const { notify } = useLegal();
  const save = async (v: any) => { const r = edit.id ? await api.patch(`/v1/legal/clients/${edit.id}`, Object.fromEntries(CLIENT_FIELDS.map((f) => [f.name, v[f.name]]))) : await api.post('/v1/legal/clients', given(v)); setEdit(null); of.reload(); if (r.conflicts?.length) setFound(r.conflicts); notify('Client saved.'); };
  return <><Panel title="Conflict check"><form className="lg-toolbar" onSubmit={(e) => { e.preventDefault(); void act('check', async () => { setFound((await api.get(`/v1/legal/clients/conflict-check?name=${encodeURIComponent(check)}`)).matches); }); }}><input aria-label="Name to check" placeholder="Name of a person or company" value={check} onChange={(e) => setCheck(e.target.value)} required /><button className="lg-btn secondary" disabled={!!busy}>Check</button></form>
    {found && (found.length ? <Conflicts list={found} /> : <Notice tone="good">No matching party or client in your matters. This checks your own records only.</Notice>)}</Panel>
    <Panel title="Clients" actions={<B onClick={() => setEdit({})}>+ New client</B>}><Load of={of}>{(d) => d.clients.length ? d.clients.map((c: any) => <Item key={c.id} icon="◉" title={c.name} sub={[c.organisation, c.email, c.phone].filter(Boolean).join(' · ') || 'No contact details'} onClick={() => setEdit(c)} />) : <Empty title="No clients yet">Add a client here, or choose one when you open a matter.</Empty>}</Load></Panel>
    {edit && <Modal title={edit.id ? 'Edit client' : 'New client'} onClose={() => setEdit(null)}><Form fields={CLIENT_FIELDS} initial={edit} submit="Save client" onSubmit={save} onCancel={() => setEdit(null)} /></Modal>}</>;
}

export function MatterPage() {
  const { route, go, notify } = useLegal(); const id = route.matterId; const tab = route.tab || 'overview'; const [edit, setEdit] = useState(false); const [link, setLink] = useState(false);
  const load = useLoad(id ? `/v1/legal/matters/${id}` : null, (d) => d.documents.some((x: any) => ['queued', 'processing'].includes(x.status))); const clients = useLoad(link ? '/v1/legal/clients' : null);
  const to = (t: string) => go({ page: 'matter', matterId: id, tab: t === 'overview' ? '' : t }, true);
  if (!id) return <Empty title="Choose a matter" action="Open My cases" onAction={() => go({ page: 'matters' })} />;
  return <Load of={load}>{({ matter: m, clients: cl, documents, deadlines, counts }) => <>
    <PageHead eyebrow={[label(m.matterType), m.caseNumber].filter(Boolean).join(' / ')} title={m.title} sub={[m.court, m.jurisdiction, m.stage].filter(Boolean).join(' · ') || 'Add the court, stage and parties with Edit.'}><Tag s={m.status} /><Tag>{label(m.confidentiality)}</Tag><B onClick={() => setEdit(true)}>Edit</B></PageHead>
    <Tabs name="Matter sections" tabs={[['overview', 'Overview'], ['documents', 'Documents', counts.documents], ['history', 'Case history', counts.proposed], ['evidence', 'Evidence', counts.evidence], ['research', 'Research'], ['drafts', 'Drafts', counts.drafts], ['dates', 'Dates']]} value={tab} onChange={to} />
    {tab === 'overview' && <div className="lg-columns"><div>
      {counts.proposed > 0 && <Notice tone="warn" action="Review now" onAction={() => to('history')}>{count(counts.proposed, 'proposed change')} to the case history {counts.proposed === 1 ? 'waits' : 'wait'} for you.</Notice>}
      <Panel title="Summary">{m.summary ? <p className="lg-pre">{m.summary}</p> : <p className="lg-muted">No summary yet.</p>}{m.issues.length > 0 && <><h3>Issues</h3><ol className="lg-ol">{m.issues.map((x: string) => <li key={x}>{x}</li>)}</ol></>}</Panel>
      <Panel title="Next dates" actions={<B onClick={() => to('dates')}>All dates</B>}>{deadlines.filter((d: any) => ['open', 'proposed'].includes(d.status)).slice(0, 5).map((d: any) => <Item key={d.id} icon="▦" title={d.title} sub={`${label(d.kind)} · ${fmtDay(d.dueAt)}`}><Tag s={d.status} /></Item>)}{!deadlines.some((d: any) => ['open', 'proposed'].includes(d.status)) && <p className="lg-muted">No open dates.</p>}</Panel></div>
      <div><Panel title="Parties">{m.parties.length ? m.parties.map((p: any, i: number) => <Item key={i} title={p.name} sub={label(p.role)} />) : <p className="lg-muted">No parties recorded.</p>}</Panel>
        <Panel title="Clients" actions={<B onClick={() => setLink(true)}>Add</B>}>{cl.length ? cl.map((c: any) => <Item key={c.id} title={c.name} sub={[label(c.role), c.email, c.phone].filter(Boolean).join(' · ')} />) : <p className="lg-muted">No client linked.</p>}</Panel>
        <Panel title="Record"><dl className="lg-dl"><dt>Opened</dt><dd>{fmtDay(m.openedOn || m.createdAt)}</dd><dt>In charge</dt><dd>{m.assignedTo || '—'}</dd><dt>History versions</dt><dd>{counts.versions}</dd><dt>Last change</dt><dd>{fmtWhen(m.updatedAt)}</dd></dl></Panel></div></div>}
    {tab === 'documents' && <DocumentsPanel matterId={id} documents={documents} reload={load.reload} />}
    {tab === 'history' && <HistoryPanel matterId={id} documents={documents} onChange={load.reload} />}
    {tab === 'evidence' && <EvidencePanel matterId={id} documents={documents} />}
    {tab === 'research' && <ResearchPanel matterId={id} />}
    {tab === 'drafts' && <DraftsPanel matterId={id} />}
    {tab === 'dates' && <DatesPanel matterId={id} />}
    {edit && <Modal title="Edit matter" onClose={() => setEdit(false)}><Form fields={MATTER_FIELDS} initial={toForm(m)} submit="Save changes" onCancel={() => setEdit(false)} onSubmit={async (v) => { await api.patch(`/v1/legal/matters/${id}`, edited(toBody(v), ['openedOn'])); setEdit(false); load.reload(); notify('Matter saved.'); }} /></Modal>}
    {link && <Modal title="Add a client to this matter" onClose={() => setLink(false)}><Load of={clients}>{(d) => d.clients.length ? <Form fields={[{ name: 'clientId', label: 'Client', required: true, options: d.clients.map((c: any) => [c.id, c.name]) }, { name: 'role', label: 'Role', required: true }]} initial={{ role: 'client' }} submit="Add client" onCancel={() => setLink(false)} onSubmit={async (v) => { await api.post(`/v1/legal/matters/${id}/clients`, v); setLink(false); load.reload(); }} /> : <Empty title="No clients yet" action="Open Clients" onAction={() => go({ page: 'matters', tab: 'clients' })} />}</Load></Modal>}
  </>}</Load>;
}

const DOC_TYPES: [string, string][] = ['document', 'agreement', 'notice', 'petition', 'reply', 'affidavit', 'order', 'judgment', 'correspondence', 'evidence', 'identity', 'other'].map((x) => [x, label(x)]);
export function DocumentsPanel({ matterId, documents, reload }: { matterId: string; documents: any[]; reload: () => void }) {
  const { openPage, notify } = useLegal(); const { act, busy } = useAct(); const [edit, setEdit] = useState<any>(null); const [gone, setGone] = useState<any>(null); const [progress, setProgress] = useState(''); const [q, setQ] = useState(''); const [hits, setHits] = useState<any[] | null>(null);
  const add = async (list: File[]) => {
    let ok = 0; for (const [i, f] of list.entries()) { setProgress(`Uploading ${i + 1} of ${list.length}: ${f.name}`);
      try { const file = await uploadFile(f); const r = await api.post(`/v1/legal/matters/${matterId}/documents`, { fileId: file.id }); ok++; if (r.duplicateOf) notify(`${f.name} is the same file as "${r.duplicateOf.title}".`); } catch (e: any) { notify(`${f.name}: ${e.message}`); } }
    setProgress(''); if (ok) { reload(); } };
  return <><DropZone multiple busy={progress} onFiles={add}>Add documents to this matter</DropZone>
    <form className="lg-toolbar" onSubmit={(e) => { e.preventDefault(); void act('search', async () => setHits((await api.get(`/v1/legal/matters/${matterId}/search?q=${encodeURIComponent(q)}`)).results)); }}><input type="search" aria-label="Search inside these documents" placeholder="Search inside this matter's documents" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setHits(null); }} required /><button className="lg-btn secondary" disabled={!!busy}>Search</button></form>
    {hits && <Panel title={count(hits.length, 'passage')}>{hits.map((h, i) => <Quote key={i} from={`${h.title}, p. ${h.page}`} onOpen={canOpen(h) ? () => openPage(h) : undefined}>{h.quote}</Quote>)}{!hits.length && <p className="lg-muted">Nothing in this matter's documents matches.</p>}</Panel>}
    <Panel title="Documents" actions={documents.length > 0 && <B busy={busy === 'extract'} onClick={() => act('extract', () => api.post(`/v1/legal/matters/${matterId}/extract`), (r) => { reload(); return `${count(r.proposed, 'new change')} and ${count(r.deadlines, 'date')} proposed. Nothing changes until you approve.`; })}>Look for events again</B>}>
      {documents.map((d) => <Item key={d.id} icon="▤" title={d.title} sub={<>{[label(d.documentType), d.documentDate && fmtDay(d.documentDate), d.pageCount && count(d.pageCount, 'page')].filter(Boolean).join(' · ')}{d.error && <span className="lg-bad"> {d.error}</span>}</>} onClick={d.pageCount ? () => openPage({ documentId: d.id, page: 1 }) : undefined}>
        {d.privileged && <Tag>Privileged</Tag>}<Tag s={d.status} />{d.status === 'failed' && <B onClick={() => act('again', () => api.post(`/v1/legal/documents/${d.id}/ingest`), 'Reading again.').then(reload)}>Try again</B>}<B onClick={() => setEdit(d)}>Edit</B><B onClick={() => setGone(d)} aria-label={`Remove ${d.title}`}>Remove</B></Item>)}
      {!documents.length && <Empty title="No documents yet">Upload agreements, notices, orders and letters. HelmUI reads each page and proposes events, dates and deadlines for you to approve.</Empty>}</Panel>
    {edit && <Modal title="Document details" onClose={() => setEdit(null)}><Form initial={edit} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'documentType', label: 'Type', required: true, half: true, options: DOC_TYPES.some(([k]) => k === edit.documentType) ? DOC_TYPES : [[edit.documentType, label(edit.documentType)], ...DOC_TYPES] }, { name: 'documentDate', label: 'Date on the document', type: 'date', half: true, hint: 'Periods such as "within 30 days" are counted from this date.' }, { name: 'privileged', label: 'Privileged', type: 'checkbox' }]} submit="Save" onCancel={() => setEdit(null)} onSubmit={async (v) => { await api.patch(`/v1/legal/documents/${edit.id}`, edited(v, ['documentDate'])); setEdit(null); reload(); }} /></Modal>}
    {gone && <Confirm title="Remove this document?" yes="Remove document" onClose={() => setGone(null)} onYes={async () => { await api.delete(`/v1/legal/documents/${gone.id}`); reload(); return true; }}>“{gone.title}” leaves this matter, together with the text read from it. Approved history keeps its events and quotes.</Confirm>}</>;
}
