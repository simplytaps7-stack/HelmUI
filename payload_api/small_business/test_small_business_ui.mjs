// Small Business UI smoke: overview, assistant panel, clients, workflow -> playbook, search, tools, landing.
// Needs the web app + API running with ALLOW_DEV_SESSION=true, and Playwright.
// Run: node payload_api/small_business/test_small_business_ui.mjs [web-url]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.argv[2] || 'http://localhost:5173').replace(/\/$/, '');
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !detail ? '' : ` :: ${detail}`}`); };
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.setDefaultTimeout(10_000);
const pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
const seen = (locator) => locator.waitFor().then(() => true, () => false);
const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, e.message.split('\n')[0]); } };
const nav = (name) => page.locator('.proto-sidebar').getByRole('button', { name, exact: true }).click();
const tag = Date.now().toString(36);

await page.goto(BASE);
ok('opens on the business overview', await seen(page.getByRole('heading', { name: /Less busywork/ })));

await step('assistant panel', async () => {
  await page.getByRole('button', { name: 'Ask your assistant' }).click();
  const panel = page.getByRole('dialog', { name: 'AI assistant chat' });
  ok('assistant opens over the overview', await seen(panel));
  await panel.getByRole('textbox').fill('/status'); await panel.getByRole('textbox').press('Enter');
  ok('panel uses the real chat engine', await seen(panel.getByText(/Compute:/)));
  await panel.getByRole('button', { name: 'Attach a document' }).click();
  ok('attach picker opens', await seen(panel.getByText('Add a document')));
  await page.keyboard.press('Escape');
  ok('Escape closes the panel', (await panel.count()) === 0);
});

await step('clients', async () => {
  await nav('Clients');
  await page.getByRole('button', { name: 'Add client' }).click();
  await page.getByLabel('Full name').fill(`Client ${tag}`);
  await page.getByLabel('Service needed').fill('Bookkeeping');
  await page.getByRole('button', { name: 'Save client' }).click();
  const stage = page.getByLabel(`Stage for Client ${tag}`);
  ok('client is saved', await seen(stage));
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok()), stage.selectOption('negotiation')]);
  await nav('Business areas');
  await page.getByRole('button', { name: /Sales & Follow-ups/ }).click();
  ok('stage change shows in the sales pipeline', await seen(page.getByRole('region', { name: 'Proposal' }).getByText(`Client ${tag}`)));
});

await step('areas', async () => {
  for (const area of ['Business Operations', 'Finance & Invoicing', 'Documents & Contracts', 'Team & Tasks', 'Meetings & Communication', 'Reporting & Admin']) {
    await page.getByRole('navigation', { name: 'Business areas' }).getByRole('button', { name: area }).click();
    ok(`area opens: ${area}`, await seen(page.getByRole('heading', { name: area, level: 2 })));
  }
});

await step('workflow', async () => {
  await page.locator('.proto-sidebar').getByRole('button', { name: /^AI workflows/ }).click();
  const views = page.getByRole('button', { name: /^View workflow/ });
  await views.first().waitFor(); ok('12 workflows listed', (await views.count()) === 12);
  await views.first().click();
  const saved = () => page.evaluate(async () => (await (await fetch('/v1/playbooks', { credentials: 'include' })).json()).playbooks.filter((p) => p.name === 'Client onboarding'));
  await page.getByRole('button', { name: 'Save as playbook' }).click();
  await page.getByText('Repeat good work.').waitFor();
  const before = await saved(); const playbook = before[0];
  ok('workflow saves as a playbook with an approval step', playbook?.latest?.steps?.filter((s) => s.kind === 'approval').length === 1);
  await page.locator('.proto-sidebar').getByRole('button', { name: /^AI workflows/ }).click();
  await views.first().click(); await page.getByRole('button', { name: 'Save as playbook' }).click();
  await page.getByText('Repeat good work.').waitFor();
  ok('saving the same workflow again adds no copy', (await saved()).length === before.length);
  // The saved playbook must really run: tasks first, then stop at the approval gate.
  const status = await page.evaluate(async (id) => {
    const call = (u, method = 'GET', body) => fetch(u, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
    let { run } = await call(`/v1/playbooks/${id}/runs`, 'POST', {});
    for (let i = 0; i < 40 && ['queued', 'running'].includes(run.status); i++) { await new Promise((r) => setTimeout(r, 500)); ({ run } = await call(`/v1/workflow-runs/${run.id}`)); }
    return run.status;
  }, playbook.id);
  ok('playbook run stops at human approval', status === 'waiting_approval', status);
});

await step('playbook copies', async () => {
  // Copies made earlier (or by other ways of saving) are shown once; different steps or a schedule keep a playbook visible.
  const name = `Copy check ${Date.now().toString(36)}`;
  const call = (u, method = 'GET', body) => page.evaluate(async ([u, method, body]) => { const r = await fetch(u, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return r.json(); }, [u, method, body]);
  const make = (n, title) => call('/v1/playbooks', 'POST', { name: n, description: '', steps: [{ id: 's1', kind: 'api', title, inputs: { tool: 'list_goals', input: {} } }] });
  const left = async () => (await call('/v1/playbooks')).playbooks.filter((p) => p.name.startsWith(name));
  const cards = page.locator('.section-card').filter({ hasText: name }).filter({ has: page.getByRole('button', { name: 'View playbook' }) });
  const open = async () => { await page.reload(); await page.locator('.proto-sidebar').getByRole('button', { name: 'Playbooks', exact: true }).click(); await cards.first().waitFor(); };
  await make(name, 'A'); await make(name, 'A'); await make(`${name} (from run)`, 'A'); await make(name, 'B');
  await open(); ok('identical playbooks show once, different steps stay', (await cards.count()) === 2, String(await cards.count()));
  ok('copy ending is not shown when the original exists', (await cards.filter({ hasText: '(from run)' }).count()) === 0);
  const [a1, a2] = (await left()).filter((p) => p.name === name && p.latest.steps[0].title === 'A');
  for (const p of [a1, a2]) await call(`/v1/playbooks/${p.id}/schedule`, 'PUT', { everyMinutes: 10080 });
  await open(); ok('scheduled copies are never hidden', (await cards.count()) === 3, String(await cards.count()));
  for (const p of [a1, a2]) await call(`/v1/playbooks/${p.id}/schedule`, 'PUT', { everyMinutes: null });
  await open(); let asked = ''; page.once('dialog', (d) => { asked = d.message(); d.accept(); });
  // A was changed last (schedule), so it is listed first.
  await cards.first().getByRole('button', { name: 'View playbook' }).click();
  await page.locator('.list-row').filter({ hasText: name }).first().getByRole('button').click();
  for (let i = 0; i < 20 && (await left()).length !== 1; i++) await page.waitForTimeout(250);
  const rest = await left(); ok('delete warns about copies, removes them, keeps the different one', /2 identical copies/.test(asked) && rest.length === 1 && rest[0].latest.steps[0].title === 'B', `${asked} left=${rest.length}`);
  for (const p of await left()) await call(`/v1/playbooks/${p.id}`, 'DELETE');
});

await step('tools', async () => {
  const tools = page.getByRole('navigation', { name: 'Work tools' });
  await tools.getByRole('button', { name: 'Computer' }).click(); ok('computer screen opens', await seen(page.getByText('Live desktop runtime')));
  await tools.getByRole('button', { name: /^Browser/ }).click(); ok('browser sessions open', await seen(page.getByLabel('Website address')));
});

await step('search', async () => {
  await page.getByRole('button', { name: 'Search your workspace' }).click();
  await page.getByRole('searchbox', { name: 'Search your workspace' }).fill(`Client ${tag}`);
  ok('search finds the client activity', await seen(page.locator('.sheet').getByText(`New lead · Client ${tag}`)));
});

await step('landing', async () => {
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`${BASE}/small-business-login.html?next=${encodeURIComponent('/\\evil.example')}`);
  await guest.getByRole('button', { name: 'Log in' }).click();
  ok('landing opens sign-in', await seen(guest.getByRole('button', { name: /Continue with Google/ })));
  ok('landing refuses an off-site return address', (await guest.evaluate(() => window.next)) === '/');
});

await step('live run in chat', async () => {
  await page.goto(BASE); await nav('Chat');
  const box = page.getByRole('textbox', { name: 'Message Helm' });
  await box.waitFor(); await page.waitForTimeout(2000); // let the history load, then take the card this run adds
  const cards = page.getByTestId('workflow-run-card'); const card = cards.nth(await cards.count());
  await box.fill('run Client onboarding'); await box.press('Enter');
  ok('chat shows the live run and asks for approval', await seen(card.getByTestId('ask-approval'), 25000));
  await card.getByRole('button', { name: 'Approve' }).click();
  ok('approving in chat finishes the run', await seen(card.getByText(/^succeeded/), 25000));
});

await step('desktop window', async () => {
  const win = await page.context().newPage(); await win.goto(`${BASE}/?view=desktop`);
  ok('desktop window has chat and zoom', await seen(win.getByRole('button', { name: 'Hide chat' })) && await seen(win.getByRole('textbox', { name: 'Message Helm' })));
  await win.getByRole('button', { name: 'Hide chat' }).click();
  ok('desktop window chat can be hidden', await seen(win.getByRole('button', { name: 'Show chat' })));
  await win.getByRole('button', { name: 'Show chat' }).click();
  const asked = win.waitForRequest((r) => r.method() === 'POST' && /\/v1\/browser\//.test(r.url()), { timeout: 8000 }).catch(() => win.getByText('Browser session ready.').last().waitFor()); // an existing session is reused
  await win.getByRole('group', { name: 'Where the assistant works' }).getByRole('button', { name: 'Browser' }).click();
  ok('desktop window can switch to the browser', await asked.then(() => true, () => false));
  await win.close();
});

await step('client messages', async () => {
  await page.goto(BASE); await nav('Business areas');
  await page.getByRole('button', { name: /Meetings & Communication/ }).first().click();
  await page.getByRole('button', { name: 'New message' }).click();
  const sheet = page.locator('.sheet').filter({ hasText: /Contact a client|No channel is connected/ });
  ok('client message sheet opens', await seen(sheet));
  if (await sheet.getByLabel('Channel').count()) { // the API has channel keys: go up to the approval, not past it
    const clients = sheet.getByLabel('Client'); const value = await clients.locator('option').filter({ hasText: '+' }).first().getAttribute('value');
    await clients.selectOption(value); await sheet.getByLabel('Channel').selectOption('sms');
    await sheet.getByLabel('Message').fill('Your quote is ready.'); await sheet.getByRole('button', { name: 'Review and approve' }).click();
    ok('message waits for approval', await seen(page.getByText('One last look')) && await seen(page.getByText('Your quote is ready.').first()));
  }
});

await step('sign out', async () => {
  await page.goto(BASE); await page.getByRole('button', { name: 'Open settings and identity' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/small-business-login/);
  ok('sign out ends the session', (await page.evaluate(() => fetch('/v1/me', { credentials: 'include' }).then((r) => r.status))) === 401);
});

ok('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
