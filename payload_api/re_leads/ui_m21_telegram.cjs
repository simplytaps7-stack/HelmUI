// RE-M21 UI check: Telegram channel status + public link in Lead automation, opt-in link from chat, and the lead's Telegram conversation in the audit trail.
// Page API calls are routed to the Telegram-configured test API (TG, default :8788); a mock Bot API runs on :8798, nothing reaches Telegram.
const { chromium } = require('playwright'); const http = require('http');
(async () => {
  const S = process.env.OUT_DIR || '.', B = process.env.WEB || 'http://localhost:5173', TG = process.env.TG || 'http://localhost:8788';
  const sent = []; const mock = http.createServer((req, res) => { let d = ''; req.on('data', c => d += c); req.on('end', () => { sent.push(JSON.parse(d || '{}')); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, result: { message_id: sent.length } })); }); }).listen(8798);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route('**/v1/**', async (route) => { const u = new URL(route.request().url()); route.fulfill({ response: await route.fetch({ url: TG + u.pathname + u.search }) }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const api = (m, path, data, headers) => ctx.request[m](TG + path, { data, headers });
  await api('post', '/v1/auth/dev-session', { email: `m21+${Date.now()}@helm.local`, name: 'Tara Broker' });
  await api('patch', '/v1/re/settings', { sendStartHour: 0, sendEndHour: 24 });
  await api('post', '/v1/re/properties', { title: 'Marina Gate 2BR', area: 'Dubai Marina', priceAed: 2400000, beds: 2, kind: 'apartment', status: 'available' });
  const lead = (await (await api('post', '/v1/re/leads', { name: 'Tariq Haddad', email: `tariq${Date.now()}@example.com`, interest: '2BR Dubai Marina', budget: 'AED 2.5M' })).json()).lead;
  const link = (await (await api('post', '/v1/agent/tools/lead_telegram_link/execute', { input: { leadId: lead.id } })).json()).output.url;
  const chat = 7100000000 + Math.floor(Math.random() * 1e6); let uid = Date.now() % 1e9;
  const hook = (text) => api('post', '/v1/re/webhooks/telegram', { update_id: ++uid, message: { message_id: uid, date: 0, chat: { id: chat, type: 'private' }, from: { id: chat, first_name: 'Tariq' }, text } }, { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' });
  await hook('/start ' + link.split('start=')[1]); await hook("What's the price? Can I see photos?");
  console.log('bot messages:', sent.map(s => s.text.split('\n')[0]));
  await p.goto(B + '/'); await p.waitForTimeout(4000);
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1500);
  const ch = p.locator('#lead-channels'); console.log('channels:', (await ch.innerText()).replace(/\s+/g, ' '));
  await ch.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/m21-telegram-channels.png` });
  await p.click('.ai-fab'); await p.waitForTimeout(500);
  for (const q of ['telegram link for Tariq Haddad', 'show audit trail for Tariq Haddad']) {
    await p.fill('.ai-dock textarea', q); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
  }
  const dockText = await p.locator('.ai-dock').innerText(); console.log('chat has link:', dockText.includes('t.me/HelmTestBot'), '| audit shows Telegram:', /Telegram linked/.test(dockText) && /replied on telegram/i.test(dockText));
  await p.locator('.ai-dock').screenshot({ path: `${S}/m21-telegram-chat.png` });
  await p.locator('.ai-dock table').last().scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.locator('.ai-dock').screenshot({ path: `${S}/m21-telegram-audit.png` });
  console.log('pageerrors', errs); await b.close(); mock.close();
})();
