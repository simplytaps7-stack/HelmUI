// RE-M12..M14 UI check: WhatsApp template setting, automation rule builder (add -> listed -> fires on a new lead), dashboard weekly trend + won revenue.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m13+${Date.now()}@helm.local`, name: 'Rina Broker' } });
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1200);
  await p.fill('input[aria-label="Template name"]', 'lead_followup'); await p.locator('#wa-template button.btn').click(); await p.waitForTimeout(800);
  console.log('template saved:', (await p.locator('#wa-template').innerText()).includes('Using lead_followup'));
  await p.fill('input[aria-label="Rule source"]', 'portal');
  await p.selectOption('select[aria-label="Rule action"]', 'set_next_action');
  await p.fill('#automation-rules input[aria-label="Rule value"]', 'Portal lead: call within 1 hour');
  await p.locator('#automation-rules button.btn').click(); await p.waitForTimeout(900);
  const rulesTxt = await p.locator('#automation-rules').innerText();
  console.log('rule listed:', rulesTxt.includes('When a lead is created from portal → set next action: Portal lead: call within 1 hour'));
  await p.locator('#automation-rules').screenshot({ path: `${S}/m13-rules.png` });
  const L = (await (await ctx.request.post(`${B}/v1/re/leads`, { data: { name: 'Pia Portal', email: `pia${Date.now()}@example.com`, source: 'portal' } })).json()).lead;
  console.log('rule fired on new lead:', L.nextAction === 'Portal lead: call within 1 hour');
  await p.locator('[data-page=reports]').click(); await p.waitForTimeout(1500);
  console.log('trend chart:', await p.locator('#weekly-trend [role=img]').count() === 1, '| revenue tile:', (await p.locator('#revenue-stat').innerText()).includes('WON REVENUE') || (await p.locator('#revenue-stat').innerText()).toLowerCase().includes('won revenue'));
  await p.locator('#weekly-trend summary').click(); await p.waitForTimeout(300);
  await p.locator('#sales-dashboard').screenshot({ path: `${S}/m14-dashboard-trends.png` });
  console.log('pageerrors', errs); await b.close();
})();
