// TN-2 UI: Find & verify evidence, Not applicable, client upload link (no login), revoke. Needs API + web on :5173.
// Run: node payload_api/tax/ui_tn2_evidence.cjs   (SHOTS=<dir> to keep screenshots)
const { chromium } = require('playwright');
const path = require('path');
const B = 'http://localhost:5173', SHOTS = process.env.SHOTS || '';
const res = []; const ok = (c, m) => { res.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const ts = Date.now();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `tn2+${ts}@helm.local`, name: 'Arjun Sharma' }, headers: { Origin: B } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const api = async (u) => (await ctx.request.get(B + u)).json();
  const shot = (pg, n) => SHOTS && pg.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  await p.goto(B); await p.waitForSelector('text=No notices yet', { timeout: 20000 });
  // Register from the sample notice (TN-1 flow).
  await p.click('.tx-pagehead >> text=New notice');
  await p.setInputFiles('input[name="file"]', path.join(__dirname, 'sample_142_notice.txt'));
  await p.waitForSelector('[data-testid="intake"]', { timeout: 40000 });
  for (const t of ['Taxpayer identity', 'The notice is genuine', 'Notice date and response deadline']) await p.check(`label:has-text("${t}") input`);
  await p.click('.tx-modal >> text=Continue'); await p.waitForSelector('.tx-pagehead >> text=ABC Technologies', { timeout: 15000 });
  const nid = (await api('/v1/tax/notices')).notices[0].id;
  // The CA already holds the bank statement in the account.
  await ctx.request.post(`${B}/v1/files/upload`, { data: { name: 'HDFC bank statement FY24-25.txt', mimeType: 'text/plain', text: 'Statement of account\nABC Technologies Pvt Ltd PAN AABCA1234K\nFY 2024-25\nCash deposit 18,40,000' }, headers: { Origin: B } });
  await p.waitForTimeout(3000);

  await p.click('role=tab[name="Documents & evidence"]'); await p.click('text=Find & verify evidence');
  await p.waitForSelector('[data-testid="ev-report"]', { timeout: 20000 }); await shot(p, 'tn2-evidence');
  const table = await p.textContent('.tx-table-wrap');
  ok(table.includes('Bank statements') && table.includes('Verified') && table.includes('amount ₹18,40,000 found'), 'bank statement found and Verified in the table');
  ok((await p.textContent('[data-testid="ev-report"]')).includes('Cash book (Issue 01) — Missing'), 'missing-document report shown');
  await p.click('tr:has-text("Transaction explanations") >> label:has-text("N/A") input'); await p.waitForTimeout(1500);
  let n = (await api(`/v1/tax/notices/${nid}`)).notice;
  ok(n.evidence.find((e) => e.doc === 'Transaction explanations').verification === 'Not applicable', 'N/A saved on server');
  ok(n.timeline[0].text.includes('marked not applicable by Arjun Sharma'), 'N/A logged in timeline');
  ok(!(await p.textContent('[data-testid="ev-report"]')).includes('Transaction explanations'), 'report drops the N/A document');

  await p.click('text=Request missing documents'); await p.waitForSelector('[data-testid="new-link"]', { timeout: 10000 });
  const url = await p.inputValue('[aria-label="Client upload link"]'); await shot(p, 'tn2-link');
  ok(/\/r\/[\w-]{20,}$/.test(url) && (await p.inputValue('[aria-label="Message for the client"]')).includes('Cash book (Issue 01)'), 'link + message shown (Transaction explanations not requested)');
  ok(!(await p.inputValue('[aria-label="Message for the client"]')).includes('Transaction explanations'), 'N/A document left out of the request');

  // Client: fresh browser, no login.
  const cctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const c = await cctx.newPage(); c.on('pageerror', (e) => errs.push(String(e)));
  await c.goto(url); await c.waitForSelector('text=Documents requested for ABC Technologies', { timeout: 15000 });
  ok((await c.textContent('main')).includes('Cash book'), 'client sees the requested list without logging in');
  await c.setInputFiles('[aria-label="Upload Cash book"]', { name: 'cashbook.txt', mimeType: 'text/plain', buffer: Buffer.from('Cash book\nABC Technologies Pvt Ltd AABCA1234K\nFY 2024-25') });
  await c.waitForSelector('text=Received “cashbook.txt”', { timeout: 15000 }); await shot(c, 'tn2-client');
  ok((await c.textContent('li:has-text("Cash book")')).includes('1 received'), 'client sees the upload counted');
  n = (await api(`/v1/tax/notices/${nid}`)).notice;
  ok(n.evidence.find((e) => e.doc === 'Cash book').fileName === 'cashbook.txt' && n.timeline[0].text.includes('Client uploaded "cashbook.txt"'), 'CA case updated + timeline');

  await p.click('role=tab[name="Overview"]'); await p.click('role=tab[name="Documents & evidence"]');
  await p.waitForSelector('text=1 file(s) received', { timeout: 10000 });
  await p.click('text=Revoke'); await p.waitForSelector('text=revoked', { timeout: 10000 });
  await c.reload(); await c.waitForSelector('text=Link not available', { timeout: 10000 });
  ok((await c.textContent('[role="alert"]')).includes('expired'), 'revoked link refuses the client');
  ok(errs.length === 0, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} PASS`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
