// RE-M23..M29 UI check: new channel pills + native CRM picker in Lead automation, broker area map, a Telegram voice note transcript in the
// audit trail, and timed AI pause from chat. Page API calls go to the provider-mock test API (TG, default :8788). Mocks here: Telegram :8798,
// STT :8795 (nothing leaves the machine).
const { chromium } = require('playwright'); const http = require('http');
(async () => {
  const S = process.env.OUT_DIR || '.', B = process.env.WEB || 'http://localhost:5173', TG = process.env.TG || 'http://localhost:8788';
  const tg = http.createServer((req, res) => { let d = ''; req.on('data', c => d += c); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.includes('/getFile')) return res.end(JSON.stringify({ ok: true, result: { file_path: 'voice/AUDIO-VIEW.oga' } }));
    if (req.url.includes('/file/bot')) { res.setHeader('Content-Type', 'audio/ogg'); return res.end('AUDIO-VIEW'); }
    res.end(JSON.stringify({ ok: true, result: { message_id: 1 } })); }); }).listen(8798);
  const stt = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ text: 'Can I see the Marina flat on Saturday morning?' })); }); }).listen(8795);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route('**/v1/**', async (route) => { const u = new URL(route.request().url()); route.fulfill({ response: await route.fetch({ url: TG + u.pathname + u.search }) }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const api = (m, path, data, headers) => ctx.request[m](TG + path, { data, headers });
  await api('post', '/v1/auth/dev-session', { email: `m29ui+${Date.now()}@helm.local`, name: 'Lina Broker' });
  await api('patch', '/v1/me/preferences', { workspaceRole: 'broker' });
  await api('patch', '/v1/re/settings', { sendStartHour: 0, sendEndHour: 24, crmProvider: 'hubspot' });
  for (const [t, area] of [['Marina Gate 2BR', 'Dubai Marina'], ['Marina Gate 3BR', 'Dubai Marina'], ['Ranches Villa', 'Arabian Ranches'], ['Hills Villa', 'Dubai Hills Estate'], ['Downtown 1BR', 'Downtown Dubai'], ['JVC Studio', 'JVC'], ['Creek 2BR', 'Dubai Creek Harbour']])
    await api('post', '/v1/re/properties', { title: t, area, priceAed: 2400000, beds: 2, kind: 'apartment', status: 'available' });
  for (const [nm, i] of [['Rana', 'Villa in Arabian Ranches'], ['Omar', '2BR Dubai Marina'], ['Huda', '3BR Dubai Marina'], ['Ali', 'Dubai Marina penthouse'], ['Sami', 'Downtown Dubai 1BR'], ['Noor', 'Dubai Hills villa']])
    await api('post', '/v1/re/leads', { name: `${nm} Map`, email: `${nm.toLowerCase()}${Date.now()}@example.com`, interest: i });
  // A linked Telegram lead sends a voice note.
  const L = (await (await api('post', '/v1/re/leads', { name: 'Lina Voice', email: `lv${Date.now()}@example.com`, interest: '2BR Dubai Marina' })).json()).lead;
  const link = (await (await api('post', '/v1/agent/tools/lead_telegram_link/execute', { input: { leadId: L.id } })).json()).output.url;
  const chat = 7400000000 + Math.floor(Math.random() * 1e6); let uid = Date.now() % 1e9;
  const hook = (m) => api('post', '/v1/re/webhooks/telegram', { update_id: ++uid, message: { message_id: uid, date: 0, chat: { id: chat, type: 'private' }, from: { id: chat, first_name: 'Lina' }, ...m } }, { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' });
  await hook({ text: '/start ' + link.split('start=')[1] }); const v = await (await hook({ voice: { file_id: 'AUDIO-VIEW', file_size: 3000, mime_type: 'audio/ogg' } })).json();
  console.log('voice note:', JSON.stringify(v.results));
  await p.goto(B + '/'); await p.waitForTimeout(4000);
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1500);
  const ch = p.locator('#lead-channels'); console.log('channels:', (await ch.innerText()).replace(/\s+/g, ' ').slice(0, 400));
  await ch.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/m29-channels-crm.png` });
  console.log('crm picker:', await p.locator('#crm-provider select').inputValue());
  await p.locator('[data-page=reports]').click(); await p.waitForTimeout(2500);
  const map = p.locator('#area-map'); console.log('map:', (await map.innerText()).replace(/\s+/g, ' ').slice(0, 300));
  await map.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/m28-area-map.png` });
  await p.click('.ai-fab'); await p.waitForTimeout(500);
  for (const q of ['show audit trail for Lina Voice', 'pause AI for Lina Voice until 9 AM']) { await p.fill('.ai-dock textarea', q); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); }
  const dock = await p.locator('.ai-dock').innerText();
  console.log('audit shows transcript:', dock.includes('Transcript: Can I see the Marina flat'), '| timed pause:', /until .*resumes automatically/.test(dock));
  await p.locator('.ai-dock').getByText('Transcript: Can I see the Marina flat').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await p.locator('.ai-dock').screenshot({ path: `${S}/m23-voice-audit.png` });
  await p.locator('.ai-dock').getByText('resumes automatically').last().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await p.locator('.ai-dock').screenshot({ path: `${S}/m29-timed-pause.png` });
  console.log('pageerrors', errs); await b.close(); tg.close(); stt.close();
})();
