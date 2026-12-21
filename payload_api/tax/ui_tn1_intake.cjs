// TN-1 UI: upload a notice in "Register", Helm fills the form, CA must confirm before saving. Needs API + web on :5173.
// Run: node payload_api/tax/ui_tn1_intake.cjs   (SHOTS=<dir> to keep screenshots)
const { chromium } = require('playwright');
const path = require('path');
const B = 'http://localhost:5173', SHOTS = process.env.SHOTS || '';
const res = []; const ok = (c, m) => { res.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const ts = Date.now();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `tn1+${ts}@helm.local`, name: 'Arjun Sharma' }, headers: { Origin: B } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const api = async (u) => (await ctx.request.get(B + u)).json();
  const shot = (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const toast = () => p.textContent('.tx-toast');
  await p.goto(B); await p.waitForSelector('text=No notices yet', { timeout: 20000 });

  // 1. Upload the 142(1) notice -> form filled from the server extraction.
  await p.click('.tx-pagehead >> text=New notice');
  await p.setInputFiles('input[name="file"]', path.join(__dirname, 'sample_142_notice.txt'));
  await p.waitForSelector('[data-testid="intake"]', { timeout: 40000 }); await shot('tn1-intake');
  const v = async (n) => p.inputValue(`[name="${n}"]`);
  ok(await v('client') === 'ABC Technologies Pvt. Ltd.' && (await v('din')).startsWith('ITBA/AST/S/142(1)'), 'client + DIN filled from the notice');
  ok(await v('period') === 'AY 2025-26' && await v('deadline') === '2026-12-23' && await v('pack') === 'Income Tax|142(1)', 'period, deadline, notice type filled');
  ok((await v('issues')).split('\n').length === 3, 'three points raised filled');
  ok((await p.textContent('[data-testid="intake"]')).includes('3 point(s) to answer'), 'summary shown');

  // 2. Saving is blocked until all three confirmations are ticked.
  await p.click('.tx-modal >> text=Continue'); await p.waitForTimeout(300);
  ok((await toast()).includes('Confirm taxpayer identity'), 'cannot save before confirming');
  ok((await api('/v1/tax/notices')).notices.length === 0, 'nothing saved yet');
  for (const t of ['Taxpayer identity', 'The notice is genuine', 'Notice date and response deadline']) await p.check(`label:has-text("${t}") input`);
  await p.click('.tx-modal >> text=Continue'); await p.waitForSelector('.tx-pagehead >> text=ABC Technologies', { timeout: 15000 }); await shot('tn1-case');
  const n = (await api('/v1/tax/notices')).notices[0];
  ok(n && n.intake && n.intake.fileName === 'sample_142_notice.txt' && n.intake.checkpoint.by === 'Arjun Sharma' && n.issues.length === 3, 'case saved with intake + confirmations');
  ok(n.timeline[0].text.includes('confirmed by Arjun Sharma'), 'timeline records who confirmed');
  const i0 = n.issues[0];
  ok(i0.ref === 'Notice p.1 line 17' && i0.amount === '18,40,000' && i0.period === 'AY 2025-26' && i0.expectedEvidence.includes('Bank statements'), 'issue keeps line ref, amount, period, expected evidence (WU-03)');

  ok((await p.textContent('.tx-issue-grid')).includes('sample_142_notice.txt · confirmed by Arjun Sharma'), 'overview shows the source and who confirmed');
  await p.click('role=tab[name="Issues & questions"]'); await shot('tn1-issues');
  ok((await p.textContent('.tx-table-wrap')).includes('₹ 18,40,000 · AY 2025-26'), 'Issues tab shows amount and period');

  // 3. Pasted text for a section with no rule pack: warning shown, section kept as-is.
  await p.click('text=Back to register'); await p.click('.tx-pagehead >> text=New notice');
  await p.click('text=…or paste the notice text');
  await p.fill('[name="noticeText"]', 'Notice u/s 143(2) of the Income-tax Act, 1961 for AY 2024-25\nDIN: ITBA/AST/S/143(2)/2026-27/99\nPAN: AAACB5678L\nTo,\nXYZ Traders\nReply on or before 30/01/2027\n1. Produce books of account and audit report for verification');
  await p.click('text=Read text'); await p.waitForSelector('[data-testid="intake"]', { timeout: 20000 });
  ok(await v('pack') === 'Income Tax|143(2)', 'unknown section kept (no rule pack option)');
  ok((await p.textContent('[aria-label="Warnings"]')).includes('No rule pack'), 'no-rule-pack warning shown');
  for (const t of ['Taxpayer identity', 'The notice is genuine', 'Notice date and response deadline']) await p.check(`label:has-text("${t}") input`);
  await p.click('.tx-modal >> text=Continue'); await p.waitForSelector('.tx-pagehead >> text=XYZ Traders', { timeout: 15000 });
  const m = (await api('/v1/tax/notices')).notices.find((x) => x.client === 'XYZ Traders');
  ok(m && m.section === '143(2)' && m.intake.fileName === null && m.intake.flags.some((f) => f.includes('No rule pack')), 'pasted-text case saved with its warnings');
  ok(errs.length === 0, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} PASS`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
