// RE-M4/M5 UI check: Management > Lead automation panel (pause, window, cap, assignment, rules, recent sends) + Chat activity > Chat sessions.
const { chromium } = require('playwright');
(async () => {
  const S = process.env.OUT_DIR || '.'; const B = process.env.WEB || 'http://localhost:5173';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `m4+${Date.now()}@helm.local`, name: 'Lena Broker' } });
  await ctx.request.patch(`${B}/v1/me/preferences`, { data: { workspaceRole: 'broker' } });
  await p.goto(B + '/'); await p.waitForTimeout(3500);
  await p.locator('[data-page=management]').click(); await p.waitForTimeout(1500);
  const panel = p.locator('#lead-automation'); await panel.scrollIntoViewIfNeeded();
  console.log('status before:', await panel.locator('.pill').first().innerText());
  await panel.getByRole('button', { name: 'Pause' }).click(); await p.waitForTimeout(800);
  console.log('status after pause:', await panel.locator('.pill').first().innerText());
  await panel.getByLabel('Max messages per lead per day').selectOption('2'); await p.waitForTimeout(600);
  await panel.getByLabel('Rule keyword', { exact: true }).fill('Marina'); await panel.getByRole('button', { name: 'Add rule' }).click(); await p.waitForTimeout(800);
  console.log('rules:', (await panel.innerText()).match(/"Marina" → \w+/)?.[0]);
  await panel.screenshot({ path: `${S}/m4-lead-automation.png` });
  const s = await (await ctx.request.get(`${B}/v1/re/settings`)).json(); console.log('server:', JSON.stringify({ paused: s.settings.paused, cap: s.settings.maxSendsPer24h, rules: s.settings.assignRules.length }));
  await panel.getByRole('button', { name: 'Resume' }).click(); await p.waitForTimeout(600);
  await panel.getByRole('button', { name: 'Run due follow-ups now' }).click(); await p.waitForTimeout(1200); console.log('toast:', await p.locator('#toast').innerText());
  await panel.getByRole('button', { name: 'Reset to defaults' }).click(); await p.waitForTimeout(1000);
  const s2 = await (await ctx.request.get(`${B}/v1/re/settings`)).json(); console.log('after reset:', JSON.stringify({ cap: s2.settings.maxSendsPer24h, rules: s2.settings.assignRules.length }));
  await p.locator('[data-page=chatactivity]').click(); await p.waitForTimeout(1200);
  console.log('sessions panel:', (await p.locator('.panel', { hasText: 'Chat sessions' }).first().innerText()).slice(0, 160).replace(/\n/g, ' | '));
  await p.screenshot({ path: `${S}/m4-chat-sessions.png` });
  console.log('pageerrors', errs); await b.close();
})();
