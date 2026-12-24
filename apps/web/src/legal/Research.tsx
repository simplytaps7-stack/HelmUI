// @ts-nocheck
// Legal research: exact passages from the library, each one checked by the lawyer.
import { useState } from 'react';
import { api } from '../api';
import { AssistantMarkdown } from '../markdown';
import { B, Empty, Item, Load, Notice, PageHead, Panel, Quote, Tag, canOpen, count, fmtDay, fmtWhen, given, label, useAct, useApp, useLegal, useLoad, useMatterOptions } from './kit';

export function ResearchPage() { return <><PageHead eyebrow="Legal practice" title="Legal research" sub="Ask a question. Get exact passages from your library, then verify each authority." /><ResearchPanel /></>; }

const TREAT = ['not_checked', 'followed', 'affirmed', 'explained', 'distinguished', 'doubted', 'reversed', 'overruled'];
export function ResearchPanel({ matterId }: { matterId?: string }) {
  const { route, go } = useLegal(); const id = route.researchId; const [q, setQ] = useState(route.q || ''); const [m, setM] = useState(matterId || ''); const [place, setPlace] = useState(''); const { act, busy } = useAct(); const matters = useMatterOptions();
  const list = useLoad(`/v1/legal/research${matterId ? `?matterId=${matterId}` : ''}`); const show = (rid: string) => go({ ...route, q: '', researchId: rid }, true);
  if (id) return <Result id={id} back={() => { show(''); list.reload(); }} />;
  return <><Panel><form className="lg-ask" onSubmit={(e) => { e.preventDefault(); void act('r', () => api.post('/v1/legal/research', given({ question: q, matterId: m, jurisdiction: place }))).then((r) => { if (r) show(r.research.id); }); }}><label>Your question<textarea rows={3} required minLength={3} placeholder="When can a High Court quash an FIR under its inherent powers?" value={q} onChange={(e) => setQ(e.target.value)} /></label>
    <div className="lg-toolbar">{!matterId && <select className="lg-select" aria-label="Matter" value={m} onChange={(e) => setM(e.target.value)}><option value="">No matter</option>{matters.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}<input aria-label="Jurisdiction" placeholder="Jurisdiction (optional)" value={place} onChange={(e) => setPlace(e.target.value)} /><button className="lg-btn primary" disabled={!!busy}>{busy ? 'Reading your library…' : 'Research'}</button></div></form></Panel>
    <Panel title="Saved research"><Load of={list}>{(d) => d.research.length ? d.research.map((r: any) => <Item key={r.id} icon="⌕" title={r.question} sub={[fmtWhen(r.createdAt), r.jurisdiction].filter(Boolean).join(' · ')} onClick={() => show(r.id)} />) : <Empty title="No research yet">Questions and the passages found for them are kept here.</Empty>}</Load></Panel></>;
}

function Result({ id, back }: { id: string; back: () => void }) {
  const load = useLoad(`/v1/legal/research/${id}`); const { openPage, go, notify } = useLegal(); const { act, busy } = useAct(); const store = useApp(); const [note, setNote] = useState<any>({});
  const verify = (r: any, verification: string, treatment = r.treatment) => act(r.id, () => api.post(`/v1/legal/research/${id}/verify`, { resultId: r.id, verification, note: note[r.id] ?? r.verificationNote ?? '', ...(TREAT.includes(treatment) ? { treatment } : {}) }), verification === 'verified' ? 'Verified. Drafts in this matter can now use it.' : undefined).then(load.reload);
  const browse = (s: any) => act('b', async () => { store.open({ type: 'browser', browser: await store.createBrowser(s.url, 'browser') }); });
  return <Load of={load}>{({ research: r, results, officialSearch }) => { const open = results.filter((x: any) => x.verification === 'unverified').length;
    return <><p><button type="button" className="lg-link" onClick={back}>← All research</button></p><Panel title={r.question} actions={r.matterId && <B onClick={() => go({ page: 'drafting', matterId: r.matterId, new: '1' })}>Draft from this matter</B>}><p className="lg-muted">{[fmtWhen(r.createdAt), r.jurisdiction].filter(Boolean).join(' · ')}</p>{r.answer && <div className="lg-answer"><AssistantMarkdown text={r.answer} /></div>}{r.answerNote && <Notice tone={r.answerSource === 'ai' ? 'warn' : ''}>{r.answerNote}</Notice>}</Panel>
      <Panel title={count(results.length, 'authority', 'authorities')} actions={open > 0 && <Tag s="unverified">{open} not verified</Tag>}>{results.map((x: any) => <article className="lg-authority" key={x.id}><div className="lg-row"><b>{x.rank}. {x.title}</b><Tag>{label(x.authorityType)}</Tag><Tag s={x.verification} />{x.authorityType === 'judgment' && <Tag s={x.treatment} />}</div><p>{[x.citation, x.court, x.decidedOn && fmtDay(x.decidedOn)].filter(Boolean).join(' · ')}</p>
        <Quote from={`Page ${x.page}`} onOpen={canOpen(x) ? () => openPage(x) : undefined}>{x.quote}</Quote>
        <div className="lg-toolbar"><input aria-label={`Note on ${x.title}`} placeholder="Your note: why it helps or hurts" value={note[x.id] ?? x.verificationNote ?? ''} onChange={(e) => setNote({ ...note, [x.id]: e.target.value })} />{x.authorityType === 'judgment' && <select className="lg-select" aria-label="Later treatment" value={TREAT.includes(x.treatment) ? x.treatment : 'not_checked'} onChange={(e) => verify(x, x.verification, e.target.value)}>{TREAT.map((t) => <option key={t} value={t}>{t === 'not_checked' ? 'Treatment not checked' : label(t)}</option>)}</select>}
          {x.verification === 'unverified' ? <><B busy={busy === x.id} onClick={() => verify(x, 'rejected')}>Reject</B><B kind="primary" busy={busy === x.id} onClick={() => verify(x, 'verified')}>I checked it: verify</B></> : <B busy={busy === x.id} onClick={() => verify(x, 'unverified')}>Undo</B>}</div></article>)}
        {!results.length && <Empty title="Nothing in your library answers this" action="Open Legal library" onAction={() => go({ page: 'library' })}>Add the Act, book or judgment first, or look it up below.</Empty>}</Panel>
      <Panel title="Look it up on an official site"><p className="lg-muted">Opens in the workspace browser. Download the judgment or Act, then add it to your library.</p><div className="lg-chips">{officialSearch.map((s: any) => <button type="button" key={s.url} disabled={!!busy} onClick={() => browse(s)}>{s.name} ↗</button>)}</div></Panel></>; }}</Load>;
}
