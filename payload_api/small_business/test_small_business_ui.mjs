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
  const [res] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/v1/playbooks') && r.request().method() === 'POST'), page.getByRole('button', { name: 'Save as playbook' }).click()]);
  const { playbook } = await res.json();
  ok('workflow saves as a playbook with an approval step', res.status() === 201 && playbook.latest?.steps?.filter((s) => s.kind === 'approval').length === 1);
  // The saved playbook must really run: tasks first, then stop at the approval gate.
  const status = await page.evaluate(async (id) => {
    const call = (u, method = 'GET', body) => fetch(u, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
    let { run } = await call(`/v1/playbooks/${id}/runs`, 'POST', {});
    for (let i = 0; i < 40 && ['queued', 'running'].includes(run.status); i++) { await new Promise((r) => setTimeout(r, 500)); ({ run } = await call(`/v1/workflow-runs/${run.id}`)); }
    return run.status;
  }, playbook.id);
  ok('playbook run stops at human approval', status === 'waiting_approval', status);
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
