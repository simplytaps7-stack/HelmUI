// RE-M8 UI check: Lead automation panel shows honest channel status; Leads page Export CSV downloads the owner's leads.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m8+${Date.now()}@helm.local`, name: 'Mo Broker' } });
  await ctx.request.post(`${B}/v1/re/leads`, { data: { name: 'Csv Lead', phone: '+971 50 111 2222', email: `csv${Date.now()}@example.com` } });
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=leads]').click(); await p.waitForTimeout(1000);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByText('Export CSV').click()]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  console.log('csv file:', dl.suggestedFilename(), '| has lead:', csv.includes('Csv Lead'), '| phone intact:', csv.includes('+971 50 111 2222'));
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1200);
  const ch = p.locator('#lead-channels'); console.log('channels:', (await ch.innerText()).replace(/\s+/g, ' '));
  await ch.scrollIntoViewIfNeeded(); await p.locator('#lead-automation').screenshot({ path: `${S}/m8-lead-channels.png` });
  console.log('pageerrors', errs); await b.close();
})();
