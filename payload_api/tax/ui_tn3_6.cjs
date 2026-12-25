// TN-3..6 UI: investigation + strategy validation, reconciliation, legal verify, server draft + validation report,
// return to Helm (case chat, versions), approve & lock, submission with acknowledgement, follow-up, team modal. Needs API + web on :5173.
// Run: node payload_api/tax/ui_tn3_6.cjs   (SHOTS=<dir> to keep screenshots)
const { chromium } = require('playwright');
const path = require('path');
const B = 'http://localhost:5173', SHOTS = process.env.SHOTS || '';
const res = []; const ok = (c, m) => { res.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const ts = Date.now();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `tn36+${ts}@helm.local`, name: 'Arjun Sharma' }, headers: { Origin: B } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const api = async (u) => (await ctx.request.get(B + u)).json();
  const shot = (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const tab = (t) => p.click(`role=tab[name="${t}"]`);
  await p.goto(B); await p.waitForSelector('text=No notices yet', { timeout: 20000 });
  await p.click('.tx-pagehead >> text=New notice');
  await p.setInputFiles('input[name="file"]', path.join(__dirname, 'sample_142_notice.txt'));
  await p.waitForSelector('[data-testid="intake"]', { timeout: 40000 });
  for (const t of ['Taxpayer identity', 'The notice is genuine', 'Notice date and response deadline']) await p.check(`label:has-text("${t}") input`);
  await p.click('.tx-modal >> text=Continue'); await p.waitForSelector('.tx-pagehead >> text=ABC Technologies', { timeout: 15000 });
  const nid = (await api('/v1/tax/notices')).notices[0].id;
  const get = async () => (await api(`/v1/tax/notices/${nid}`)).notice;
  await ctx.request.post(`${B}/v1/files/upload`, { data: { name: 'HDFC bank statement FY24-25.txt', mimeType: 'text/plain', text: 'Statement of account\nABC Technologies Pvt Ltd PAN AABCA1234K\nFY 2024-25\nCash deposit 18,40,000' }, headers: { Origin: B } });
  await p.waitForTimeout(3000);
  await tab('Documents & evidence'); await p.click('text=Find & verify evidence'); await p.waitForSelector('[data-testid="ev-report"]', { timeout: 20000 });

  // Drafting before the strategy is validated is refused and sends the CA to the Issues tab.
  await p.click('.tx-pagehead >> text=Generate AI draft'); await p.waitForTimeout(1500);
  ok(await p.isVisible('[data-testid="investigation"]'), 'draft refused before strategy validation -> Issues tab');
  await p.click('text=Run investigation'); await p.waitForSelector('[data-testid="investigation"] >> text=Response strategy', { timeout: 15000 });
  ok((await p.textContent('[data-testid="investigation"]')).includes('Not validated'), 'findings + strategy shown, not validated'); await shot('tn3-investigation');
  await p.fill('[aria-label="Approach Issue 01"]', 'Explain deposits from sales receipts; bank statement enclosed.'); await p.click('[data-testid="investigation"] h3'); await p.waitForTimeout(1200);
  ok((await get()).strategy.rows[0].approach.startsWith('Explain deposits from sales'), 'CA edits the strategy approach');
  await p.click('text=Validate strategy'); await p.waitForSelector('text=Validated by Arjun Sharma', { timeout: 10000 });
  ok(true, 'CA validates strategy');

  await tab('Reconciliation'); await p.waitForSelector('[data-testid="recon"]');
  await p.fill('[aria-label="Record amount Issue 01"]', '18,00,000'); await p.click('[data-testid="recon"] h3'); await p.waitForSelector('text=Unmatched — ₹40,000', { timeout: 10000 });
  ok(true, 'reconciliation recomputes difference from CA figure'); await shot('tn3-recon');
  ok((await p.getAttribute('[aria-label="Explanation Issue 01"]', 'placeholder')) === 'Required — explain the difference', 'unmatched row asks for an explanation');
  await p.fill('[aria-label="Record amount Issue 01"]', '18,40,000'); await p.click('[data-testid="recon"] h3'); await p.waitForTimeout(1200);

  await tab('Legal rules'); await p.waitForSelector('[data-testid="legal"] >> text=Unverified');
  await p.fill('[aria-label="Official source for Section 142(1)"]', 'https://example.com/142'); await p.click('[data-testid="legal"] >> button:has-text("Verify")'); await p.waitForTimeout(1000);
  ok((await p.textContent('.tx-toast')).includes('official source'), 'unofficial source refused');
  await p.fill('[aria-label="Official source for Section 142(1)"]', 'https://www.indiacode.nic.in/handle/123456789/2435'); await p.click('[data-testid="legal"] >> button:has-text("Verify")');
  await p.waitForSelector('[data-testid="legal"] >> text=Verified by Arjun Sharma', { timeout: 10000 }); ok(true, 'citation verified against official source'); await shot('tn3-legal');

  await p.click('.tx-pagehead >> text=Generate AI draft'); await p.waitForSelector('[data-testid="validation"]', { timeout: 60000 });
  const v = await p.textContent('[data-testid="validation"]');
  ok(v.includes('ready for approval') && v.includes('Notice coverage') && v.includes('Annexure A'), 'server draft with validation report + annexure index'); await shot('tn4-draft');
  ok((await p.inputValue('[aria-label="Response draft"]')).includes('Section 142(1) of the Income-tax Act, 1961:'), 'verified citation in the letter');

  await tab('Review & approval'); await p.fill('[aria-label="Task for the AI"]', 'Add that deposits are from cash sales recorded in the books');
  await p.click('text=Return to Helm'); await p.waitForSelector('[data-testid="case-chat"] >> text=Version 2 ready', { timeout: 60000 });
  ok((await p.textContent('[data-testid="versions"]')).includes('returned by Arjun Sharma'), 'return -> chat reply + version history'); await shot('tn5-chat');
  await p.click('text=Approve & lock'); await p.waitForSelector('text=Version 2 approved and locked', { timeout: 10000 });
  let n = await get(); ok(n.status === 'Approved' && n.approval.version === 2, 'approved and locked v2');

  await tab('Submission & follow-up'); await p.waitForSelector('[data-testid="submission"] >> text=Approved version exists');
  await p.fill('[aria-label="Acknowledgement number"]', 'ITBA/EPR/2026/123'); await p.click('text=Record submission');
  await p.waitForSelector('text=acknowledgement ITBA/EPR/2026/123', { timeout: 10000 }); await shot('tn5-submitted');
  n = await get(); ok(n.status === 'Submitted' && n.submission.version === 2, 'submission recorded with ack');
  ok(await p.isDisabled('.tx-pagehead >> text=Rebuild AI draft'), 'draft frozen after submission');
  await p.selectOption('[aria-label="Outcome"]', 'Hearing scheduled'); await p.fill('[aria-label="Next date"]', '2027-01-15'); await p.fill('[aria-label="Follow-up note"]', 'Personal hearing');
  await p.click('[data-testid="submission"] >> button:has-text("Record")'); await p.waitForSelector('[data-testid="submission"] >> text=next date 2027-01-15', { timeout: 10000 });
  n = await get(); ok(n.status === 'Hearing scheduled' && n.deadline === '2027-01-15', 'follow-up updates status + deadline'); await shot('tn6-followup');

  await p.click('.tx-sidebar >> text=Team & roles'); await p.waitForSelector('role=dialog[name="Team and roles"]');
  await p.fill('[aria-label="Member email"]', `assoc+${ts}@helm.local`); await p.click('role=dialog >> button:has-text("Add")');
  await p.waitForSelector(`role=dialog >> text=assoc+${ts}@helm.local — associate`, { timeout: 10000 }); ok(true, 'team member added'); await shot('g4-team');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close(); console.log(`\n${res.filter(Boolean).length}/${res.length} PASS`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
