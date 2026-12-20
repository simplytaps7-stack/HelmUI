// RE-M22 UI check (broker): Notifications dropdown + desktop alerts toggle, team access select, CRM sync field, SMS/voice/Telegram channel pills,
// Areas tile grid on the sales dashboard, and the Flow tab with the moving pointer in a chat run card.
// Page API calls go to the provider-configured test API (TG, default :8788, Twilio/Telegram pointed at local mocks); nothing leaves this machine.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.', B = process.env.WEB || 'http://localhost:5173', TG = process.env.TG || 'http://localhost:8788';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.grantPermissions(['notifications'], { origin: B });
  await ctx.route('**/v1/**', async (route) => { const u = new URL(route.request().url()); route.fulfill({ response: await route.fetch({ url: TG + u.pathname + u.search }) }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const api = (m, path, data) => ctx.request[m](TG + path, { data });
  const me = (await (await api('post', '/v1/auth/dev-session', { email: `m22ui+${Date.now()}@helm.local`, name: 'Lina Broker' })).json()).user;
  await api('patch', '/v1/me/preferences', { workspaceRole: 'broker' });
  await api('patch', '/v1/re/settings', { sendStartHour: 0, sendEndHour: 24 });
  for (const [t, area, st] of [['Ranches Villa A', 'Arabian Ranches', 'available'], ['Ranches Villa B', 'Arabian Ranches', 'sold'], ['Marina Gate 2BR', 'Dubai Marina', 'available'], ['Marina Gate 3BR', 'Dubai Marina', 'available'], ['JVC Studio', 'JVC', 'available']])
    await api('post', '/v1/re/properties', { title: t, area, priceAed: 2400000, beds: 2, kind: 'apartment', status: st });
  for (const [nm, i] of [['Rana', 'Villa in Arabian Ranches'], ['Omar', '2BR Dubai Marina'], ['Huda', '3BR Dubai Marina'], ['Ali', 'Dubai Marina penthouse']])
    await api('post', '/v1/re/leads', { name: `${nm} Area`, email: `${nm.toLowerCase()}${Date.now()}@example.com`, interest: i });
  await p.goto(B + '/'); await p.waitForTimeout(4000);
  // Notifications: an escalation arrives while the page is open -> dropdown lists it.
  // a lead links Telegram and complains -> the AI stops and escalates (real notification), then the 30s poll picks it up
  const L = (await (await api('post', '/v1/re/leads', { name: 'Faris Complaint', email: `faris${Date.now()}@example.com`, interest: '2BR Dubai Marina' })).json()).lead;
  const link = (await (await api('post', '/v1/agent/tools/lead_telegram_link/execute', { input: { leadId: L.id } })).json()).output.url;
  const chat = 7200000000 + Math.floor(Math.random() * 1e6); let uid = Date.now() % 1e9;
  const hook = (text) => ctx.request.post(TG + '/v1/re/webhooks/telegram', { data: { update_id: ++uid, message: { message_id: uid, date: 0, chat: { id: chat, type: 'private' }, from: { id: chat, first_name: 'Faris' }, text } }, headers: { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' } });
  await hook('/start ' + link.split('start=')[1]); await hook('This is unacceptable, nobody called me back. I will talk to my lawyer.');
  await p.reload(); await p.waitForTimeout(3500);
  await p.locator('.notif-wrap > button').click(); await p.waitForTimeout(600);
  console.log('notif menu:', (await p.locator('.notif-wrap .usermenu').innerText()).replace(/\s+/g, ' ').slice(0, 160));
  await p.locator('.notif-wrap [role=menuitemcheckbox]').click(); await p.waitForTimeout(500);
  console.log('desktop alerts:', await p.locator('.notif-wrap [role=menuitemcheckbox]').innerText());
  await p.screenshot({ path: `${S}/m22-notifications.png` }); await p.keyboard.press('Escape'); await p.mouse.click(700, 500);
  // Team access select.
  await p.locator('[data-page=team]').click(); await p.waitForTimeout(1200);
  const acc = p.locator('select[aria-label="Lead access"]'); console.log('access options:', (await acc.innerText()).replace(/\s+/g, ' '));
  await acc.selectOption('manager'); await acc.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: `${S}/m22-team-access.png` });
  // Channels + CRM sync.
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1500);
  await p.fill('input[aria-label="CRM webhook URL"]', 'https://crm.example.com/helm-webhook'); await p.locator('#crm-sync button', { hasText: 'Save' }).click(); await p.waitForTimeout(1200);
  console.log('crm:', (await p.locator('#crm-sync').innerText()).replace(/\s+/g, ' ').slice(0, 200));
  console.log('channels:', (await p.locator('#lead-channels').innerText()).replace(/\s+/g, ' '));
  await p.locator('#crm-sync').evaluate(el => el.scrollIntoView({ block: 'start' })); await p.mouse.wheel(0, -120); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/m22-crm-channels.png` });
  await api('patch', '/v1/re/settings', { crmWebhookUrl: null });
  // Areas on the sales dashboard.
  await p.locator('[data-page=reports]').click(); await p.waitForTimeout(2000);
  const av = p.locator('#area-view'); console.log('areas:', (await av.innerText()).replace(/\s+/g, ' ').slice(0, 220));
  await av.evaluate(el => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${S}/m22-area-view.png` });
  // Flow tab in a chat run card.
  await p.click('.ai-fab'); await p.waitForTimeout(500);
  await p.fill('.ai-dock textarea', 'run A1 for new lead: Kareem Nasser, kareem.n@example.com, +971 55 321 7788, 3BR Dubai Marina, budget AED 3.2M'); await p.keyboard.press('Enter');
  const card = p.locator('[data-testid="workflow-run-card"]').last(); await card.waitFor({ timeout: 30000 });
  for (let i = 0; i < 45; i++) { if (/succeeded 6\/6|failed/.test(await card.innerText())) break; await p.waitForTimeout(1000); }
  await card.locator('[data-testid="live-audit"] summary').click(); await p.waitForTimeout(800);
  await card.locator('[role="tab"]', { hasText: /^Flow$/ }).click(); await p.waitForTimeout(900);
  const flow = card.locator('[data-testid="run-flow"]'); console.log('flow:', (await flow.innerText()).replace(/\s+/g, ' '), '| current step:', await flow.locator('[aria-current=step]').innerText());
  await flow.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.locator('.ai-dock').screenshot({ path: `${S}/m22-run-flow.png` });
  console.log('pageerrors', errs); await b.close();
})();
