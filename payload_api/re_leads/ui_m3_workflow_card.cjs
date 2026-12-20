// RE-M3 UI check: RE dock chat Browser/Computer toggle + live A1 workflow card (needs API :8787, worker, web :5173).
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const ts = Date.now();
  const r = await ctx.request.post('http://localhost:5173/v1/auth/dev-session', { data: { email: `m3+${ts}@helm.local`, name: 'Maya Agent' } });
  console.log('session', r.status());
  await ctx.request.patch('http://localhost:5173/v1/me/preferences', { data: { workspaceRole: 'agent' } });
  await ctx.request.post('http://localhost:5173/v1/re/properties', { data: { title: 'Marina Gate 2BR', area: 'Dubai Marina', priceAed: 2400000, beds: 2, kind: 'apartment', status: 'available' } });
  await p.goto('http://localhost:5173/'); await p.waitForTimeout(4000);
  await p.click('.ai-fab'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${S}/m3-dock-open.png` });
  const browserBtn = p.locator('.ai-dock button[aria-pressed]'); console.log('mode buttons', await browserBtn.count(), await browserBtn.allTextContents());
  await p.locator('.ai-dock button', { hasText: 'Computer' }).click(); console.log('computer pressed', await p.locator('.ai-dock button', { hasText: 'Computer' }).getAttribute('aria-pressed'));
  await p.locator('.ai-dock button', { hasText: 'Browser' }).click();
  await p.fill('.ai-dock textarea', 'run A1 for new WhatsApp lead: Omar Saeed, +971 52 400 1188, 2BR Marina apartment, budget 2.5M, ready this month');
  await p.keyboard.press('Enter');
  const card = p.locator('[data-testid="workflow-run-card"]');
  try { await card.first().waitFor({ timeout: 30000 }); } catch(e) { await p.screenshot({ path: `${S}/m3-fail.png` }); console.log(await p.locator(".ai-dock").innerText()); throw e; }
  await p.waitForTimeout(1200); await p.screenshot({ path: `${S}/m3-card-live.png` });
  for (let i = 0; i < 40; i++) { const t = await card.first().innerText(); if (/succeeded 6\/6|failed/.test(t)) break; await p.waitForTimeout(1000); }
  console.log('CARD:\n' + await card.first().innerText());
  await card.first().scrollIntoViewIfNeeded(); await p.waitForTimeout(2500); await p.screenshot({ path: `${S}/m3-card-done.png` }); console.log("dashboard:", (await p.locator(".stat, .kpi, [class*=card]").first().innerText().catch(()=>"?")).slice(0,80));
  console.log('pageerrors', errs);
  await b.close();
})();
