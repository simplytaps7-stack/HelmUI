// Case assistant dock UI ("Ask AI"): open, quick action, typed request, CA decision refused, phone layout. Needs API (no AI key) + web on :5173.
const { chromium } = require('playwright');
const B = 'http://localhost:5173', SHOTS = process.env.SHOTS || '';
const res = []; const ok = (c, m) => { res.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const ts = Date.now();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const post = (u, data) => ctx.request.post(B + u, { data, headers: { Origin: B } });
  await post('/v1/auth/dev-session', { email: `asst-ui+${ts}@helm.local`, name: 'Arjun Sharma' });
  await post('/v1/tax/notices', { ref: `NTC-UI-${ts}`, client: 'Northstar Traders', dept: 'Income Tax', section: '142(1)', period: 'AY 2025-26', deadline: '2027-01-20', priority: 'High', din: 'ITBA/1', issues: [{ ask: 'Explain cash deposits in bank', action: '', status: 'Open' }] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(B); await p.click('text=Northstar Traders'); await p.waitForSelector('.tx-pagehead >> text=Northstar Traders');
  await p.click('role=button[name="Open AI assistant"]'); await p.waitForSelector('role=dialog[name="AI assistant"]');
  ok((await p.textContent('[data-testid="assistant-thread"]')).includes('Ready to help with Northstar Traders'), 'dock opens with greeting');
  await p.click('.ai-dock-suggest >> text=Do everything'); await p.waitForSelector('.ai-dock-msg.ai >> text=Investigation:', { timeout: 30000 });
  ok((await p.textContent('[data-testid="assistant-thread"]')).includes('Validate strategy'), 'quick action runs steps and names the CA step');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/assistant-desktop.png` });
  await p.fill('[aria-label="Message to Helm"]', 'approve it'); await p.keyboard.press('Enter');
  await p.waitForSelector('.ai-dock-msg.ai >> text=That is a CA decision', { timeout: 15000 }); ok(true, 'Enter sends; CA decision refused');
  await p.click('role=tab[name="Issues & questions"]'); ok((await p.textContent('[data-testid="investigation"]')).includes('Response strategy'), 'case screen updated by the assistant');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  const d = await p.locator('.ai-dock').boundingBox(); ok(d && d.x >= 0 && d.x + d.width <= 390, 'dock fits a phone screen');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/assistant-phone.png` });
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close(); console.log(`\n${res.filter(Boolean).length}/${res.length} PASS`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
