// RE-M9 UI check: lead row shows the next action and a Take over / Hand back to AI toggle backed by /takeover.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m9+${Date.now()}@helm.local`, name: 'Sara Agent' } });
  const L = (await (await ctx.request.post(`${B}/v1/re/leads`, { data: { name: 'Takeover Lead', phone: '+971501112233', nextAction: 'Book viewing: lead asked for Saturday' } })).json()).lead;
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=leads]').click(); await p.waitForTimeout(1000);
  const row = p.locator('#leadTable tr', { hasText: 'Takeover Lead' });
  console.log('next action shown:', (await row.innerText()).includes('Book viewing'));
  await row.getByText('Take over').click(); await p.waitForTimeout(1200);
  const after = await row.innerText(); console.log('human pill + hand back:', after.includes('Human') && after.includes('Hand back to AI'));
  const api = await (await ctx.request.get(`${B}/v1/re/leads`)).json(); console.log('api aiPaused:', api.leads.find(l => l.id === L.id).cadence.aiPaused);
  await row.screenshot({ path: `${S}/m9-lead-takeover.png` });
  await row.getByText('Hand back to AI').click(); await p.waitForTimeout(1200); console.log('handed back:', (await row.innerText()).includes('Take over'));
  console.log('pageerrors', errs); await b.close();
})();
