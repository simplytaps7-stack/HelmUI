// RE-M19 UI check: chat run card "Live execution & audit" panel with Timeline/Tools/Models/Approvals/Safety/Audit/Self-improvement tabs.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m19+${Date.now()}@helm.local`, name: 'Lina Broker' } });
  await ctx.request.patch(`${B}/v1/re/settings`, { data: { sendStartHour: 0, sendEndHour: 24 } });
  await ctx.request.post(`${B}/v1/re/properties`, { data: { title: 'Marina Gate 2BR', area: 'Dubai Marina', priceAed: 2400000, beds: 2, kind: 'apartment', status: 'available' } });
  await p.goto(B + '/'); await p.waitForTimeout(4000);
  await p.click('.ai-fab'); await p.waitForTimeout(500);
  await p.fill('.ai-dock textarea', 'run A1 for new WhatsApp lead: Omar Saeed, +971 52 400 1188, 2BR Marina apartment, budget AED 2.5M, ready this month');
  await p.keyboard.press('Enter');
  const card = p.locator('[data-testid="workflow-run-card"]').first(); await card.waitFor({ timeout: 30000 });
  for (let i = 0; i < 40; i++) { if (/succeeded 6\/6|failed/.test(await card.innerText())) break; await p.waitForTimeout(1000); }
  await card.locator('[data-testid="live-audit"] summary').click(); await p.waitForTimeout(1500);
  const panel = card.locator('[role="tabpanel"]'); const out = {}, full = {};
  for (const t of ['Timeline', 'Tools', 'Models', 'Approvals', 'Safety', 'Audit', 'Self-improvement']) {
    await card.locator('[role="tab"]', { hasText: new RegExp(`^${t}$`) }).click(); await p.waitForTimeout(400);
    full[t] = (await panel.innerText()).replace(/\s+/g, ' '); out[t] = full[t].slice(0, 140);
    if (t === 'Timeline' || t === 'Safety') { await panel.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.locator('.ai-dock').screenshot({ path: `${S}/m19-live-audit-${t.toLowerCase()}.png` }); }
  }
  console.log(JSON.stringify(out, null, 1));
  console.log('timeline has run.succeeded:', full.Timeline.includes('run.succeeded'), '| tools show lead_capture:', out.Tools.includes('lead_capture'), '| safety shows consent check:', /consent/.test(out.Safety), '| audit shows run id:', /wfr_/.test(out.Audit));
  console.log('aria tabs:', await card.locator('[role="tab"][aria-selected="true"]').count() === 1);
  console.log('pageerrors', errs); await b.close();
})();
