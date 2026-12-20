// RE-M10/M11 UI check: Import CSV from the Leads page (leads enriched), Outreach panel sends only to consented leads shown.
const { chromium } = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m10+${Date.now()}@helm.local`, name: 'Omar Broker' } });
  await ctx.request.patch(`${B}/v1/re/settings`, { data: { sendStartHour: 0, sendEndHour: 24 } });
  const n = String(Date.now()).slice(-7);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'm10-')), 'leads.csv');
  fs.writeFileSync(f, `name,phone,email,consent\nAhmed Consented,050${n},ahmed${n}@acme-homes.ae,granted\nNo Consent,052${n},,\n`);
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=leads]').click(); await p.waitForTimeout(800);
  await p.setInputFiles('input[aria-label="Import leads CSV"]', f); await p.waitForTimeout(1500);
  const table = await p.locator('#leadTable').innerText();
  console.log('imported + enriched:', table.includes('Ahmed Consented') && table.includes('Acme Homes · United Arab Emirates'));
  await p.getByRole('button', { name: 'Outreach' }).click(); await p.waitForTimeout(400);
  console.log('consent count:', await p.locator('#outreach-panel small').first().innerText());
  await p.locator('#outreach-panel button.btn').click(); await p.waitForTimeout(2000);
  console.log('result:', (await p.locator('#outreach-result').innerText()).replace(/\s+/g, ' '));
  await p.locator('#outreach-panel').screenshot({ path: `${S}/m10-outreach.png` });
  console.log('pageerrors', errs); await b.close();
})();
