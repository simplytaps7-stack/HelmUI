// TN-0 UI: tax workspace loads/saves through /v1/tax/notices. Needs API (ALLOW_DEV_SESSION=true) + web on :5173.
// Run: node payload_api/tax/ui_tn0_persistence.cjs   (SHOTS=<dir> to keep screenshots)
const { chromium } = require('playwright');
const B = 'http://localhost:5173', SHOTS = process.env.SHOTS || '';
const res = []; const ok = (c, m) => { res.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const ts = Date.now();
(async () => {
  const b = await chromium.launch();
  const user = async (email) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email, name: 'Arjun Sharma' }, headers: { Origin: B } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    return { ctx, p, errs, api: async (path) => (await ctx.request.get(B + path)).json() };
  };
  const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

  // A: two cases saved by an older build in this browser are moved to the account.
  const A = await user(`tn0-a+${ts}@helm.local`);
  await A.p.goto(B); await A.p.evaluate(() => localStorage.setItem('helm:tax:notices', JSON.stringify([
    { id: 'NTC-OLD-1', client: 'Old Local Client', dept: 'Income Tax', section: '142(1)', title: 'Local case', received: '01 Dec 2026', deadline: '2026-12-30', priority: 'High', status: 'Investigation', din: 'ITBA/OLD/1', period: 'AY 2025-26', assignedCA: 'Arjun Sharma', issues: [{ ask: 'Explain cash deposits', action: 'From sales', status: 'In progress' }], evidence: [{ doc: 'Cash book', issue: 'Issue 01', availability: 'Available', verification: 'Extracted' }], reconcile: [], timeline: [{ at: '2026-12-01T09:00:00Z', text: 'Notice uploaded locally' }] },
    { id: 'NTC-OLD-2', client: 'Second Local Client', dept: 'GST', section: '73', title: 'Local GST', received: '02 Dec 2026', deadline: '2027-01-10', priority: 'Normal', status: 'Evidence review', din: 'ZD-OLD-2', period: 'FY 2022-23', assignedCA: 'Arjun Sharma', issues: [{ ask: 'GSTR-1 vs 3B gap', action: 'Credit notes', status: 'In progress' }], evidence: [], reconcile: [], timeline: [] },
  ])));
  await A.p.reload(); await A.p.waitForSelector('text=Old Local Client', { timeout: 15000 });
  let list = (await A.api('/v1/tax/notices')).notices;
  ok(list.length === 2 && list.some((x) => x.ref === 'NTC-OLD-1'), 'browser cases moved to the account (2 on server, refs kept)');
  ok(list.find((x) => x.ref === 'NTC-OLD-1').timeline.some((t) => t.text === 'Notice uploaded locally'), 'moved case keeps its timeline');
  ok(await A.p.evaluate(() => localStorage.getItem('helm:tax:notices')) === null, 'browser copy removed after the move');

  // Draft → approve → edit withdraws approval, all on the server.
  await A.p.click('text=Old Local Client');
  // TN-4: investigation + CA-validated strategy come before drafting.
  await A.p.click('role=tab[name="Issues & questions"]'); await A.p.click('text=Run investigation'); await A.p.click('text=Validate strategy'); await A.p.waitForSelector('text=Validated by Arjun Sharma');
  await A.p.click('.tx-pagehead >> text=Generate AI draft');
  await A.p.waitForSelector('.tx-editor', { timeout: 20000 }); await A.p.waitForTimeout(500);
  let c = (await A.api('/v1/tax/notices')).notices.find((x) => x.ref === 'NTC-OLD-1');
  ok(c.draft && c.draft.text.includes('142(1)') && c.status === 'Pending approval', `draft + status saved on server (${c.status})`);
  ok(/^Draft v1 passes every rule/.test(c.timeline[0].text), 'draft result logged in server timeline');
  await A.p.click('role=tab[name="Review & approval"]'); await A.p.click('text=Approve & lock'); await A.p.waitForTimeout(500);
  c = (await A.api('/v1/tax/notices')).notices.find((x) => x.ref === 'NTC-OLD-1');
  ok(c.status === 'Approved' && c.approval && c.approval.by === 'Arjun Sharma', 'approval saved on server');
  await A.p.click('role=tab[name="Response draft"]'); await A.p.fill('.tx-editor', 'Short reply'); await A.p.waitForTimeout(1500);
  c = (await A.api('/v1/tax/notices')).notices.find((x) => x.ref === 'NTC-OLD-1');
  ok(!c.approval && c.status === 'Needs consultant input' && c.draft.text === 'Short reply', 'edit after approval: approval withdrawn on server');
  ok(c.timeline.filter((t) => t.text.includes('approval withdrawn')).length === 1, 'withdrawal logged once (not per keystroke)');

  // Register a new notice through the form.
  await A.p.click('text=Back to register'); await A.p.click('text=New notice');
  await A.p.setInputFiles('input[name=file]', { name: 'notice.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await A.p.fill('input[name=client]', 'Form Client LLP'); await A.p.fill('input[name=din]', 'ITBA/FORM/9'); await A.p.fill('input[name=period]', 'AY 2024-25');
  await A.p.fill('input[name=deadline]', '2027-01-15'); await A.p.fill('textarea[name=issues]', 'Explain loan from director');
  await A.p.click('.tx-modal >> text=Continue'); await A.p.waitForSelector('h1:has-text("Form Client LLP")');
  list = (await A.api('/v1/tax/notices')).notices;
  ok(list.some((x) => x.client === 'Form Client LLP' && x.din === 'ITBA/FORM/9' && x.issues[0].ask === 'Explain loan from director'), 'registered notice saved on server');

  // Reload: everything comes back from the server.
  await A.p.reload(); await A.p.waitForSelector('text=Form Client LLP');
  ok(await A.p.isVisible('text=Second Local Client'), 'after reload all cases come from the server');
  await shot(A.p, 'tn0-dashboard');

  // A failed save is shown and nothing pretends to be saved.
  await A.p.route('**/v1/tax/notices/**', (r) => r.request().method() !== 'GET' ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'down', message: 'Service unavailable', retryable: true } }) }) : r.continue());
  await A.p.click('text=Second Local Client'); await A.p.click('.tx-pagehead >> text=Generate AI draft'); await A.p.waitForTimeout(1500);
  ok(/Service unavailable/.test(await A.p.textContent('.tx-toast')), 'failed server call is shown to the user');
  c = (await A.api('/v1/tax/notices')).notices.find((x) => x.ref === 'NTC-OLD-2');
  ok(!c.draft && c.status === 'Evidence review', 'server unchanged after failed save');
  await A.p.unroute('**/v1/tax/notices/*');

  // B: new user, empty state → load sample cases; does not see A's cases.
  const Bu = await user(`tn0-b+${ts}@helm.local`);
  await Bu.p.goto(B); await Bu.p.waitForSelector('text=No notices yet');
  ok(!(await Bu.p.isVisible('text=Old Local Client')), "other user does not see A's cases");
  await Bu.p.click('text=load the 5 sample cases'); await Bu.p.waitForSelector('text=Vardhan Realty');
  ok((await Bu.api('/v1/tax/notices')).notices.length === 5, 'sample cases loaded for the new user (5)');
  ok(A.errs.length + Bu.errs.length === 0, `no page errors ${[...A.errs, ...Bu.errs].join(' | ')}`);
  console.log(`\n${res.filter(Boolean).length}/${res.length} PASS`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.log('ERROR', e.message); process.exit(1); });
