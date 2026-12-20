// RE-M6 UI check: a viewing booked by the lead tools appears in Visits & Calendar (upcoming list) with its time.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m6+${Date.now()}@helm.local`, name: 'Vera Agent' } });
  const prop = (await (await ctx.request.post(`${B}/v1/re/properties`, { data: { title: 'Marina Gate 2BR', area: 'Dubai Marina', priceAed: 2400000, beds: 2, status: 'available' } })).json()).property;
  const lead = (await (await ctx.request.post(`${B}/v1/re/leads`, { data: { name: 'Hana Viewing', email: `hana${Date.now()}@example.com`, stage: 'qualified' } })).json()).lead;
  const t = new Date(Date.now() + 86400000); t.setUTCHours(10, 0, 0, 0);
  const r = await (await ctx.request.post(`${B}/v1/agent/tools/lead_book_viewing/execute`, { data: { input: { leadId: lead.id, propertyId: prop.id, startsAt: t.toISOString(), notify: false } } })).json();
  console.log('booked:', r.output?.viewing?.title);
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=calendar]').click(); await p.waitForTimeout(1500);
  const txt = await p.locator('#calendar, main').first().innerText();
  console.log('calendar shows viewing:', txt.includes('Viewing: Marina Gate 2BR'));
  await p.screenshot({ path: `${S}/m6-calendar-viewing.png` });
  console.log('pageerrors', errs); await b.close();
})();
