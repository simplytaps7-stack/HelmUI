// RE-M7 UI check: Reports page shows the Sales dashboard (AI vs human) with live numbers from /v1/re/analytics.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m7+${Date.now()}@helm.local`, name: 'Dana Broker' } });
  const h = (await (await ctx.request.post(`${B}/v1/re/leads`, { data: { name: 'Hugo Human', email: `hugo${Date.now()}@example.com`, source: 'referral' } })).json()).lead;
  await ctx.request.patch(`${B}/v1/re/leads/${h.id}`, { data: { stage: 'contacted', contactState: 'connected' } });
  await ctx.request.post(`${B}/v1/agent/tools/lead_capture/execute`, { data: { input: { text: `New WhatsApp lead: Aria Agent, aria${Date.now()}@example.com, 2BR Marina budget 2.5m` } } });
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=reports]').click(); await p.waitForTimeout(1500);
  const panel = p.locator('#sales-dashboard'); const txt = await panel.innerText();
  console.log('dashboard visible:', await panel.isVisible(), '| has AI/human:', /Actions · AI \/ human/i.test(txt), '| leads 2:', /New leads\s*2\b/i.test(txt));
  await p.locator('select[aria-label="Dashboard period"]').selectOption('7'); await p.waitForTimeout(800);
  await panel.screenshot({ path: `${S}/m7-sales-dashboard.png` });
  console.log('pageerrors', errs); await b.close();
})();
