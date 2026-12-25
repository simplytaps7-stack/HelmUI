// "Start here": the 12 steps from notice to closure, each with example data. Finished example = look; practice case = do.
// Data and practice steps come from /v1/tax/journey; the bar walks the real case screens, so what people see is the product itself.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { fmtDate, type Notice } from './rules';

export type JourneyState = { finished: string | null; practice: string | null; next: number; link: string | null; preparing?: boolean };
type Step = { title: string; who: 'Client' | 'Helm' | 'CA' | 'CA + Helm' | 'Department'; what: string; look: string; tab: string; target: string; button: string; facts: (n: Notice) => [string, string][] };
const amt = (v: any) => (v ? `₹${v}` : '—');
const last = <T,>(a?: T[]) => (a ?? [])[(a ?? []).length - 1];
export const STEPS: Step[] = [
  { title: 'A notice arrives', who: 'CA', tab: 'overview', target: '[data-tour="notice"]', button: 'Register the notice',
    what: 'The client forwards a letter from the tax department. You upload or paste it, and Helm reads out who it is for, the reference number, the questions and the last date.',
    look: 'the client, the reference number (DIN), the last date to reply and what the department is asking.',
    facts: (n) => [['Client', n.client], ['Letter', `${n.dept}, section ${n.section}, ${n.period}`], ['Reference (DIN)', n.din || '—'], ['Reply due', fmtDate(n.deadline)]] },
  { title: 'Helm explains it in plain words', who: 'CA + Helm', tab: 'overview', target: '[data-testid="brief"]', button: 'Explain and accept',
    what: 'Tax letters are hard to read. Helm writes a simple version for the client and a professional one for you. The client sees it only after you accept it.',
    look: '“Notice explained”: the plain words, the professional brief, and where each question is in the letter.',
    facts: (n) => [['In plain words', n.brief?.simple || '—'], ['Accepted by', n.brief?.acceptedBy || '—']] },
  { title: 'One owner, clear dates', who: 'CA', tab: 'overview', target: '.tx-case-hero', button: 'Assign owner and dates',
    what: 'The case gets one responsible person, a priority and inner dates for documents, draft and approval, so the last date is never a surprise.',
    look: 'the assigned CA, the priority and the time remaining at the top of the case.',
    facts: (n) => [['Owner', n.assignedCA], ['Priority', n.priority], ['Dates', n.timeline.find((t) => t.text.startsWith('Case owner'))?.text.split('Internal dates: ')[1] || '—']] },
  { title: 'Questions become a document list', who: 'Helm', tab: 'issues', target: '.tx-case-body', button: 'List the documents needed',
    what: 'Helm splits the letter into separate questions and lists the documents that answer each one. Nobody has to guess what to collect.',
    look: 'one row for each question, with the amount and the documents that prove the answer.',
    facts: (n) => n.issues.map((i, k) => [`Question ${k + 1}`, `${i.ask.split(/[.,]/)[0]} → ${(i.expectedEvidence ?? []).join(' + ')}`] as [string, string]) },
  { title: 'The client sends documents', who: 'Client', tab: 'evidence', target: '[data-testid="link-docs"]', button: 'Send the link, let the client answer',
    what: 'You share one secure link. The client needs no account: they upload files, ask a question, or say they do not have something.',
    look: 'the upload link at the bottom: files received, the client’s question and the CA’s answer.',
    facts: (n) => [['Files received', n.evidence.filter((e) => e.fileName).map((e) => e.doc).join(', ') || '—'], ['Client asked', 'Do you need the whole year or only March 2025?'], ['CA replied', 'The whole financial year 2024-25, please.']] },
  { title: 'Documents checked, figures compared', who: 'Helm', tab: 'reconcile', target: '[data-testid="recon"]', button: 'Check and compare',
    what: 'Helm checks that every file belongs to this client and year, then compares the department’s figures with the client’s records. Differences need an explanation before anyone can approve.',
    look: 'the matched cash deposits, and the ₹2,50,000 turnover difference with its explanation.',
    facts: (n) => n.reconcile.filter((r) => r.issue).map((r) => [r.particular, `${amt(r.amountA)} against ${amt(r.amountB)} → ${r.result}`] as [string, string]) },
  { title: 'Law checked, position agreed', who: 'CA', tab: 'legal', target: '[data-testid="legal"]', button: 'Check the law, agree the position',
    what: 'Helm lists the sections that apply. The CA checks each one on the official government site and agrees how to answer. Unchecked law never goes into the reply.',
    look: 'the section marked “Verified”, who checked it and the official source.',
    facts: (n) => [...(n.legal ?? []).map((l: any) => [l.provision, `${l.status}${l.verifiedBy ? ` by ${l.verifiedBy}` : ''}`] as [string, string]), ['Position agreed by', n.strategy?.validatedBy || '—']] },
  { title: 'Helm writes the reply', who: 'Helm', tab: 'draft', target: '.tx-draft', button: 'Write the draft',
    what: 'Helm drafts a point-by-point reply from the checked facts only, lists the enclosures, and tests it against the rules for that section.',
    look: 'the letter and its rule check. Every rule should have a tick.',
    facts: (n) => [['Rules passed', n.draft ? `${n.draft.checks.filter((c) => c.ok).length} of ${n.draft.checks.length}` : '—'], ['Enclosures', String(n.annexures?.length ?? 0)]] },
  { title: 'The CA reviews and corrects', who: 'CA', tab: 'approval', target: '.tx-case-body', button: 'Correct the wording',
    what: 'The CA reads the reply next to the facts, edits it, or sends it back to Helm with an instruction. Every change is checked again.',
    look: 'the review board: facts, draft and open points side by side.',
    facts: (n) => [['Correction made', 'Added: “The assessee has co-operated fully…”'], ['Versions kept', String((n.versions ?? []).length)]] },
  { title: 'A person approves', who: 'CA', tab: 'approval', target: '[data-testid="approval"]', button: 'Approve and lock',
    what: 'Only a CA can approve. Approval locks that exact text; if anything changes later, the approval is withdrawn.',
    look: 'who approved, when, and which version is locked.',
    facts: (n) => [['Approved by', n.approval?.by || '—'], ['Locked version', n.approval?.version ? `Version ${n.approval.version}` : '—']] },
  { title: 'The reply is filed', who: 'CA', tab: 'submission', target: '[data-testid="submission"]', button: 'Record the filing',
    what: 'You file on the government website yourself. Helm gives you a final checklist, then keeps the acknowledgement number and the exact text you filed.',
    look: 'the acknowledgement number, date and filed version.',
    facts: (n) => [['Acknowledgement', n.submission?.ackNumber || '—'], ['Filed on', n.submission ? fmtDate(n.submission.submittedOn) : '—'], ['In time', n.submission && n.submission.submittedOn <= (n.submission.deadline || n.deadline) ? 'Yes, before the last date' : '—']] },
  { title: 'The department answers, case closed', who: 'Department', tab: 'timeline', target: '.tx-case-body', button: 'Record the answer and close',
    what: 'Hearings, more questions or a final order are recorded on the same case. Closing it keeps the full history for later.',
    look: 'the full history, from the first letter to the final order, with who did what and when.',
    facts: (n) => [['Result', n.followups?.[0]?.note || '—'], ['Status', n.status], ['Events recorded', String(n.timeline.length)]] },
];
const WHO: Record<string, string> = { Client: 'The client', Helm: 'Helm', CA: 'You (the CA)', 'CA + Helm': 'Helm, then you', Department: 'The tax department' };

export function JourneyPage({ st, setSt, reload, notices, walk, openCase, onFeedback, toast, role, start }: { start: 'see' | 'do'; st: JourneyState | null; setSt: (s: JourneyState) => void; reload: () => Promise<Notice[]>; notices: Notice[]; walk: (i: number) => void; openCase: (id: string, tab: string) => void; onFeedback: () => void; toast: (m: string) => void; role: string }) {
  const [sel, setSel] = useState(0); const [busy, setBusy] = useState(''); const [mode, setMode] = useState(start);
  const done = st?.next ?? 1, finished = notices.find((n) => n.id === st?.finished), practice = notices.find((n) => n.id === st?.practice);
  const run = async (label: string, work: () => Promise<JourneyState>) => { setBusy(label); try { const s = await work(); await reload(); setSt(s); return s; } catch (e: any) { toast(e?.message || String(e)); return null; } finally { setBusy(''); } };
  const load = (reset = false) => run('load', () => api.post<JourneyState>('/v1/tax/journey/start', reset ? { reset: true } : {}));
  const doStep = async (i: number) => { const s = await run('step', () => api.post<JourneyState>('/v1/tax/journey/step', { step: i + 1 })); if (s) toast(i === 11 ? 'All 12 steps done. Well done!' : `Step ${i + 1} done`); };
  useEffect(() => { if (mode === 'do') setSel(Math.min(done, 12) - 1); }, [mode, done]);
  const s = STEPS[sel], n = mode === 'see' ? finished : practice, isDone = sel + 1 < done;

  if (!st) return <section className="tx-page tx-active"><p>Loading the guide…</p></section>;
  return <section className="tx-page tx-active" data-testid="journey">
    <div className="tx-pagehead"><div><div className="tx-eyebrow">Start here</div><h1>From tax notice to closed case, in 12 steps</h1><p>A business gets a letter from the tax department. Follow it from the first day to the final order, using example data.</p></div></div>
    {!finished ? <div className="tx-panel tx-j-load"><h3>{busy || st.preparing ? 'Preparing your example…' : 'Load the example data'}</h3><p>{busy || st.preparing ? 'Helm is running a complete case. This takes a few seconds.' : 'Adds one finished example and a practice case to your workspace, both marked “Sample”. Nothing is sent to anyone, and you can remove them anytime.'}</p>{!busy && !st.preparing && role !== 'associate' && <button className="tx-btn tx-primary" onClick={() => void load()}>Load example data</button>}{role === 'associate' && <p>Ask a CA in your firm to load it.</p>}</div> : <>
      <div className="tx-j-modes" role="tablist" aria-label="How to use the guide">
        <button role="tab" aria-selected={mode === 'see'} className={mode === 'see' ? 'on' : ''} onClick={() => { setMode('see'); setSel(0); }}><b>1. See a finished example</b><small>{finished.client}: every step filled in</small></button>
        <button role="tab" aria-selected={mode === 'do'} className={mode === 'do' ? 'on' : ''} onClick={() => setMode('do')}><b>2. Try it yourself</b><small>{practice?.client || 'Green Leaf Foods Pvt. Ltd.'}: {Math.min(done - 1, 12)} of 12 steps done</small></button>
      </div>
      {mode === 'see' && <div className="tx-j-play"><button className="tx-btn tx-primary" onClick={() => walk(0)}>▶ Walk me through all 12 steps</button><span>Opens the real screens one by one. Just press Next.</span></div>}
      <div className="tx-j">
        <ol className="tx-j-list">{STEPS.map((x, i) => { const tick = mode === 'see' || i + 1 < done; return <li key={i}><button className={`${sel === i ? 'on' : ''}${tick ? ' done' : ''}`} aria-current={sel === i ? 'step' : undefined} onClick={() => setSel(i)}><i>{mode === 'do' && tick ? '✓' : i + 1}</i><span><b>{x.title}</b><small>{WHO[x.who]}</small></span></button></li>; })}</ol>
        <article className="tx-panel tx-j-card" aria-live="polite">
          <div className="tx-eyebrow">Step {sel + 1} of 12 · {WHO[s.who]}</div><h2>{s.title}</h2><p>{s.what}</p>
          {n && (mode === 'see' || isDone) ? <><h4>Example data</h4><dl>{s.facts(n).map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></> : mode === 'do' && <p className="tx-j-note">{sel + 1 === done ? 'Your turn: press the button and Helm fills in the example data for this step.' : `Finish step ${done} first.`}</p>}
          <div className="tx-j-actions">
            {mode === 'see' ? <button className="tx-btn tx-primary" onClick={() => walk(sel)}>Show me on the real screen</button>
              : <>{!isDone && <button className="tx-btn tx-primary" disabled={!!busy || sel + 1 !== done || role === 'associate'} onClick={() => void doStep(sel)}>{busy === 'step' ? 'Working…' : s.button}</button>}{isDone && practice && <button className="tx-btn" onClick={() => openCase(practice.id, s.tab)}>See the result on the case</button>}{sel === 4 && isDone && st.link && <a className="tx-btn" href={st.link} target="_blank" rel="noreferrer">Open the client’s page ↗</a>}</>}
            {mode === 'see' && sel > 0 && <button className="tx-btn" onClick={() => setSel(sel - 1)}>← Back</button>}{mode === 'see' && sel < 11 && <button className="tx-btn" onClick={() => setSel(sel + 1)}>Next step →</button>}
          </div>
          {mode === 'do' && done > 12 && <div className="tx-j-done"><b>You finished the whole journey.</b> Tell us what was clear and what was not. <button className="tx-btn tx-primary" onClick={onFeedback}>Give feedback</button></div>}
        </article>
      </div>
      <div className="tx-j-foot"><span>Everything here is made up for training. No real client, no real filing, nothing is sent.</span>{role !== 'associate' && <><button className="tx-textlink" disabled={!!busy} onClick={() => void load(true)}>{busy === 'load' ? 'Working…' : 'Start again'}</button><button className="tx-textlink" disabled={!!busy} onClick={() => void run('load', () => api.delete<JourneyState>('/v1/tax/journey'))}>Remove example data</button></>}</div>
    </>}
  </section>;
}

/** Shown above the real case screens while the finished example is being walked through. */
export function WalkBar({ step, go, stop }: { step: number; go: (i: number) => void; stop: (finished?: boolean) => void }) {
  const s = STEPS[step];
  useEffect(() => {
    let el: Element | null = null;
    const t = setTimeout(() => { el = document.querySelector(s.target); el?.classList.add('tx-j-focus'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450);
    return () => { clearTimeout(t); el?.classList.remove('tx-j-focus'); };
  }, [step]);
  return <div className="tx-j-bar" role="region" aria-label="Guide" aria-live="polite">
    <div className="tx-j-dots" aria-hidden="true">{STEPS.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
    <div className="tx-j-bar-row"><div><b>Step {step + 1} of 12: {s.title}</b><p><u>{WHO[s.who]}</u> {s.what}</p><p className="tx-j-look">👀 Look at {s.look}</p></div>
      <div className="tx-j-actions">{step > 0 && <button className="tx-btn" onClick={() => go(step - 1)}>← Back</button>}<button className="tx-btn tx-primary" onClick={() => (step < 11 ? go(step + 1) : stop(true))}>{step < 11 ? 'Next →' : 'Finish: now try it yourself'}</button><button className="tx-textlink" onClick={() => stop()}>All steps</button></div></div>
  </div>;
}
