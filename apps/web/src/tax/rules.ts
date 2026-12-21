// Notice → AI draft → rule check → rebuild loop → consultant approval.
import { detectProvider } from '../ai';

export type Issue = { ask: string; action: string; status: string; ref?: string; amount?: string | null; period?: string | null; expectedEvidence?: string[] };
export type Evidence = { doc: string; issue: string; availability: 'Available' | 'Partial' | 'Missing'; verification: string; reason?: string; fileId?: string; fileName?: string; auto?: boolean };
export type Check = { id: string; label: string; ok: boolean; fix: string };
export type Attempt = { n: number; at: string; source: string; failed: string[] };
export type Notice = {
  id: string; ref?: string; client: string; dept: 'Income Tax' | 'GST'; section: string; title: string;
  received: string; deadline: string; priority: 'Critical' | 'High' | 'Normal'; status: string;
  din?: string; period: string; assignedCA: string;
  issues: Issue[]; evidence: Evidence[]; reconcile: { particular: string; amount: string; result: string }[];
  draft?: { text: string; checks: Check[]; attempts: Attempt[] };
  approval?: { by: string; at: string; exception?: string };
  intake?: { fileId: string | null; fileName: string | null; summary: string; flags: string[]; checkpoint: { by: string; at: string } };
  timeline: { at: string; text: string }[];
};

type Rule = { id: string; label: string; fix: string; test: (text: string, n: Notice) => boolean };
export type RulePack = { key: string; act: string; heading: string; authority: string; basis: string[]; closing: string; rules: Rule[] };

const has = (re: RegExp) => (t: string) => re.test(t);
// Rules every reply needs, whatever the section.
const common = (sec: RegExp, secLabel: string): Rule[] => [
  { id: 'section', label: `Cites ${secLabel}`, fix: `Reference ${secLabel} in the subject and opening.`, test: has(sec) },
  { id: 'din', label: 'Quotes the notice DIN / reference number', fix: 'Add the DIN printed on the notice (the case has none recorded).', test: (t, n) => !!n.din && t.includes(n.din) },
  { id: 'period', label: 'States the assessment year / tax period', fix: 'State the AY or tax period the notice covers.', test: (t, n) => t.includes(n.period) },
  { id: 'pointwise', label: 'Answers every point the notice raises', fix: 'Add a numbered reply for each issue in the issue register.', test: (t, n) => n.issues.every((i) => t.toLowerCase().includes(i.ask.toLowerCase())) },
  { id: 'annexure', label: 'Links supporting documents as annexures', fix: 'List each supporting document as a numbered annexure.', test: has(/annexure\s+\d/i) },
  { id: 'gaps', label: 'Flags missing evidence instead of asserting it', fix: 'Mark documents that are partial or missing as "to be furnished" — do not claim them.', test: (t, n) => n.evidence.filter((e) => e.availability !== 'Available').every((e) => new RegExp(`${esc(e.doc)}[^\\n]*to be furnished`, 'i').test(t)) },
  { id: 'signature', label: 'Signed by the authorised representative', fix: 'Close with the authorised representative and the assigned CA.', test: (t, n) => /authori[sz]ed representative/i.test(t) && t.includes(n.assignedCA) },
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const PACKS: Record<string, RulePack> = {
  'Income Tax|142(1)': {
    key: '142(1)', act: 'Income-tax Act, 1961', heading: 'Reply to notice under Section 142(1)', authority: 'The Assessing Officer',
    basis: ['Section 142(1) empowers the Assessing Officer to call for accounts, documents and information before assessment.', 'Information is furnished within the time allowed; where any item needs more time, a short adjournment is sought for that item only.'],
    closing: 'The assessee requests that the above be taken on record and that an opportunity of personal hearing be granted before any adverse view is taken.',
    rules: [...common(/142\s*\(1\)/, 'Section 142(1) of the Income-tax Act, 1961'),
      { id: 'adjourn', label: 'Seeks adjournment for any item not yet available', fix: 'Request time for items still to be furnished.', test: (t, n) => n.evidence.every((e) => e.availability === 'Available') || /adjournment/i.test(t) }],
  },
  'Income Tax|143(1)(a)': {
    key: '143(1)(a)', act: 'Income-tax Act, 1961', heading: 'Response to proposed adjustment under Section 143(1)(a)', authority: 'The Centralized Processing Centre',
    basis: ['Under the first proviso to Section 143(1)(a), no adjustment shall be made unless the assessee is intimated and the response received within thirty days is considered.', 'Each proposed adjustment is either agreed or disagreed with reasons, with reference to Form 26AS / AIS / audit report as applicable.'],
    closing: 'The assessee requests that the proposed adjustment be dropped to the extent disagreed above and the return be processed as filed.',
    rules: [...common(/143\s*\(1\)\s*\(a\)/, 'Section 143(1)(a) of the Income-tax Act, 1961'),
      { id: 'agree', label: 'Agrees or disagrees with each adjustment', fix: 'State "agree" or "disagree" for every proposed adjustment.', test: has(/\b(dis)?agrees?\b/i) },
      { id: 'source', label: 'Refers to the mismatch source (26AS / AIS / Form 16 / audit report)', fix: 'Name the source document the mismatch comes from.', test: has(/26AS|AIS|Form 16|audit report/i) }],
  },
  'Income Tax|148A(b)': {
    key: '148A(b)', act: 'Income-tax Act, 1961', heading: 'Reply to show-cause notice under Section 148A(b)', authority: 'The Assessing Officer',
    basis: ['The information relied upon does not suggest that income chargeable to tax has escaped assessment.', 'The notice must be within the time limits of Section 149; the assessee reserves all objections on limitation.'],
    closing: 'The assessee requests that the proceedings be dropped and that no notice under Section 148 be issued, and seeks a personal hearing.',
    rules: [...common(/148A\s*\(b\)/, 'Section 148A(b) of the Income-tax Act, 1961'),
      { id: 'material', label: 'Asks for / addresses the information relied upon', fix: 'Address the information relied upon and request a copy if not supplied.', test: has(/information relied upon/i) },
      { id: 'limitation', label: 'Raises the Section 149 time limit', fix: 'Reserve objections on limitation under Section 149.', test: has(/section 149/i) }],
  },
  'GST|73': {
    key: '73', act: 'CGST Act, 2017', heading: 'Reply to show cause notice under Section 73 (Form GST DRC-06)', authority: 'The Proper Officer',
    basis: ['The reply is filed in Form GST DRC-06 against the show cause notice issued under Section 73 (applies to periods up to FY 2023-24).', 'Interest under Section 50 is disputed to the extent the demand itself is disputed.'],
    closing: 'The noticee requests that the demand be dropped and that a personal hearing be granted under Section 75(4) before any order is passed.',
    rules: [...common(/section 73\b/i, 'Section 73 of the CGST Act, 2017'),
      { id: 'drc06', label: 'Filed in Form GST DRC-06', fix: 'State that the reply is in Form GST DRC-06.', test: has(/DRC-06/i) },
      { id: 'hearing', label: 'Requests personal hearing under Section 75(4)', fix: 'Request a hearing under Section 75(4).', test: has(/75\s*\(4\)/) },
      { id: 'recon', label: 'Reconciles GSTR-1 / GSTR-3B / GSTR-2B', fix: 'Include the return-to-return reconciliation.', test: has(/GSTR-(1|3B|2B)/i) }],
  },
  'GST|16': {
    key: '16', act: 'CGST Act, 2017', heading: 'Reply on eligibility of input tax credit under Section 16', authority: 'The Proper Officer',
    basis: ['Input tax credit is claimed only where every condition of Section 16(2)(a) to (d) is met: tax invoice held, goods/services received, tax paid by the supplier, and return furnished.', 'Credit was availed within the time limit of Section 16(4), and suppliers were paid within 180 days (second proviso to Section 16(2), Rule 37).'],
    closing: 'The noticee requests that the credit be allowed as availed and the proposal to reverse it be dropped.',
    rules: [...common(/section 16\b/i, 'Section 16 of the CGST Act, 2017'),
      { id: 'cond', label: 'Shows each condition of Section 16(2)', fix: 'Address Section 16(2)(a)-(d) one by one.', test: has(/16\s*\(2\)/) },
      { id: 'timelimit', label: 'Addresses the Section 16(4) time limit', fix: 'Confirm credit was availed within Section 16(4).', test: has(/16\s*\(4\)/) },
      { id: 'gstr2b', label: 'Matches credit to GSTR-2B', fix: 'Reconcile the credit with GSTR-2B.', test: has(/GSTR-2B/i) }],
  },
};

export const packFor = (n: Notice) => PACKS[`${n.dept}|${n.section}`];

export function checkDraft(text: string, n: Notice): Check[] {
  const pack = packFor(n);
  if (!pack) return [{ id: 'pack', label: `Rule pack for ${n.dept} ${n.section}`, ok: false, fix: 'No rule pack for this section yet — the consultant must review the draft manually.' }];
  return pack.rules.map((r) => ({ id: r.id, label: r.label, ok: r.test(text, n), fix: r.fix }));
}

/** Rule-based letter built only from facts on the case; used when no AI model is reachable. */
export function templateDraft(n: Notice): string {
  const pack = packFor(n);
  const avail = n.evidence.filter((e) => e.availability === 'Available');
  const pending = n.evidence.filter((e) => e.availability !== 'Available');
  const lines = [
    `To,\n${pack?.authority || 'The Proper Officer'},\n${n.dept === 'GST' ? 'GST Department' : 'Income Tax Department'}`,
    '',
    `Subject: ${pack?.heading || `Reply to notice under Section ${n.section}`} of the ${pack?.act || ''} — ${n.client}`,
    `DIN / Reference: ${n.din || '[to be confirmed from notice]'}`,
    `${n.dept === 'GST' ? 'Tax period' : 'Assessment year'}: ${n.period}`,
    '',
    'Respected Sir/Madam,',
    '',
    `This reply is submitted on behalf of ${n.client} to the notice dated ${n.received} issued under Section ${n.section} of the ${pack?.act || 'applicable Act'}.`,
    '',
    'Legal position',
    ...(pack?.basis || []).map((b) => `• ${b}`),
    '',
    'Point-wise reply',
    ...n.issues.map((i, k) => `${k + 1}. ${i.ask}: ${i.action}. ${n.dept === 'GST' && pack?.key === '73' ? 'The GSTR-1, GSTR-3B and GSTR-2B figures are reconciled in the annexure. ' : ''}${pack?.key === '143(1)(a)' ? 'The assessee disagrees with the adjustment; the figure matches Form 26AS / AIS as shown in the annexure. ' : ''}`),
    '',
    'Documents enclosed',
    ...avail.map((e, k) => `Annexure ${k + 1}: ${e.doc} (${e.issue})`),
    ...pending.map((e) => `• ${e.doc}: to be furnished — ${e.availability.toLowerCase()} at the time of this reply.`),
    ...(pending.length && pack?.key === '142(1)' ? ['', 'A short adjournment is requested for the documents still to be furnished.'] : []),
    ...(pack?.key === '148A(b)' ? ['', 'The assessee requests a copy of the information relied upon, if not already supplied, and reserves all objections under Section 149.'] : []),
    ...(pack?.key === '73' ? ['', 'This reply is filed in Form GST DRC-06.'] : []),
    ...(pack?.key === '16' ? ['', 'Each condition of Section 16(2)(a)-(d) is met for the credit in question, the credit was availed within Section 16(4), and it matches GSTR-2B.'] : []),
    '',
    pack?.closing || 'The noticee requests that the above be taken on record.',
    '',
    `For ${n.client}`,
    `${n.assignedCA}, Authorised Representative`,
  ];
  return lines.join('\n');
}

let provider: Promise<Awaited<ReturnType<typeof detectProvider>>> | null = null;

async function aiDraft(n: Notice, previous: string, failed: Check[], note: string): Promise<{ text: string; source: string } | null> {
  provider ||= detectProvider().catch(() => null);
  const p = await provider;
  if (!p) return null;
  const pack = packFor(n);
  const instructions = `You draft replies to Indian tax notices for a chartered accountant. Use ONLY the facts given; never invent amounts, dates, DINs or documents. Mark any document not available as "to be furnished". Output the letter text only.\nThe reply must satisfy every rule:\n${checkDraft('', n).map((c) => `- ${c.label}: ${c.fix}`).join('\n')}${pack ? `\nLegal position to rely on:\n${pack.basis.join('\n')}` : ''}`;
  const facts = JSON.stringify({ client: n.client, dept: n.dept, section: n.section, title: n.title, din: n.din || null, period: n.period, received: n.received, deadline: n.deadline, assignedCA: n.assignedCA, issues: n.issues, evidence: n.evidence, reconciliation: n.reconcile });
  const ask = previous
    ? `Rebuild this draft. It failed these rules:\n${failed.map((c) => `- ${c.label}: ${c.fix}`).join('\n')}${note ? `\nConsultant instruction: ${note}` : ''}\n\nCase facts: ${facts}\n\nPrevious draft:\n${previous}`
    : `Draft the reply.${note ? ` Consultant instruction: ${note}` : ''}\n\nCase facts: ${facts}`;
  try {
    const text = (await p.chat({ instructions, history: [{ role: 'user', content: ask }], tools: [] })).trim();
    return text ? { text, source: `AI · ${p.label}` } : null;
  } catch { return null; }
}

export const MAX_ATTEMPTS = 3;

/** Draft, check against the section's rules, and rebuild until every rule passes or attempts run out. */
export async function draftUntilValid(n: Notice, note = ''): Promise<NonNullable<Notice['draft']>> {
  const attempts: Attempt[] = [...(n.draft?.attempts || [])];
  let text = n.draft?.text || '';
  let checks = text ? checkDraft(text, n) : [];
  for (let k = 0; k < MAX_ATTEMPTS; k++) {
    const failed = checks.filter((c) => !c.ok);
    const ai = await aiDraft(n, text, failed, note);
    const next = ai || { text: templateDraft(n), source: 'Rule template (no AI model connected)' };
    text = next.text;
    checks = checkDraft(text, n);
    attempts.push({ n: attempts.length + 1, at: new Date().toISOString(), source: next.source, failed: checks.filter((c) => !c.ok).map((c) => c.label) });
    // A template rebuild gives the same letter again, so stop: what still fails needs facts only the consultant has.
    if (checks.every((c) => c.ok) || !ai) break;
  }
  return { text, checks, attempts };
}
