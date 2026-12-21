// 2-minute demo: the real Helm app (live AI) on sample data. Telegram goes to a local simulated Bot API (labelled on screen).
const { chromium } = require('playwright');
const B = 'http://localhost:5173', V = '/tmp/claude-0/s/536772759777/scratchpad/vid2', TG = 'http://127.0.0.1:8798';
const n = Date.now() % 100000, chat = 7200000000 + n;
const LOG = []; let t0 = 0; const mark = (s) => { const t = ((Date.now() - t0) / 1000).toFixed(1); LOG.push(`${t}s ${s}`); console.log(t + 's', s); };

// ---------- overlays (pointer-events:none so the real UI stays clickable) ----------
const OVERLAY_CSS = `
#dv-cap{position:fixed;left:400px;right:600px;bottom:22px;z-index:99990;pointer-events:none;background:rgba(32,18,60,.94);color:#fff;font:600 22px/1.35 'Inter',system-ui;padding:14px 20px;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.28);transition:opacity .3s}
#dv-cap small{display:block;font:500 13px system-ui;opacity:.75;margin-top:6px}
#dv-cap b.k{display:inline-block;background:#C9A7F2;color:#20123C;border-radius:8px;padding:1px 9px;margin-right:8px;font-size:17px;vertical-align:2px}
#dv-steps{position:fixed;top:80px;left:420px;z-index:99990;pointer-events:none;display:flex;gap:6px;font:700 19px system-ui}
#dv-steps span{padding:7px 13px;border-radius:999px;background:#EEE7F5;color:#6B5A7A;border:1px solid #DCCDE6;transition:all .25s}
#dv-steps span.on{background:#20123C;color:#fff;border-color:#20123C;transform:scale(1.08)}
#dv-steps span.done{background:#D9F2E3;color:#1D6B3F;border-color:#A9DDBF}
#dv-phone{position:fixed;left:18px;top:150px;width:350px;height:560px;z-index:99980;pointer-events:none;background:#E7EEF4;border:10px solid #1B1B1F;border-radius:38px;box-shadow:0 18px 50px rgba(0,0,0,.35);display:flex;flex-direction:column;overflow:hidden;font:14px/1.38 system-ui;transition:opacity .3s}
#dv-phone .hd{background:#517DA2;color:#fff;padding:12px 14px;font-weight:700}
#dv-phone .hd small{display:block;font-weight:500;opacity:.85;font-size:11px}
#dv-phone .ms{flex:1;padding:10px;display:flex;flex-direction:column;gap:8px;overflow:hidden;justify-content:flex-end}
#dv-phone .m{max-width:84%;padding:8px 11px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;box-shadow:0 1px 1px rgba(0,0,0,.12);animation:pop .35s ease}
#dv-phone .bot{background:#fff;align-self:flex-start;border-bottom-left-radius:4px}
#dv-phone .me{background:#DCF8C6;align-self:flex-end;border-bottom-right-radius:4px}
#dv-phone .tag{position:absolute;bottom:0;left:0;right:0;background:#FFE9A8;color:#5A4500;font:700 11px system-ui;text-align:center;padding:4px}
@keyframes pop{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}
#dv-slide{position:fixed;inset:0;z-index:99999;pointer-events:none;background:linear-gradient(135deg,#20123C 0%,#3B2266 60%,#5B3A8E 100%);color:#fff;display:flex;flex-direction:column;justify-content:center;padding:0 150px;font-family:'Inter',system-ui;transition:opacity .45s}
#dv-slide h1{font:800 66px/1.08 Georgia,serif;margin:0 0 22px}
#dv-slide h2{font:700 24px system-ui;letter-spacing:.16em;color:#C9A7F2;margin:0 0 18px;text-transform:uppercase}
#dv-slide p,#dv-slide li{font:500 28px/1.45 system-ui;margin:0;color:#EFE7FA}
#dv-slide ul{margin:0;padding-left:30px}
#dv-slide .grid{display:grid;grid-template-columns:1fr 1fr;gap:20px 60px}
#dv-slide .card{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:20px 24px}
#dv-slide .card b{display:block;font:800 22px system-ui;color:#fff;margin-bottom:6px}
#dv-slide .card span{font:500 19px/1.4 system-ui;color:#E4D9F3}
#dv-slide .foot{position:absolute;left:150px;bottom:40px;font:500 16px system-ui;color:#BFAAD8}
#dv-slide .big{font:800 54px system-ui;color:#fff}
.re21 .ai-dock{width:600px !important;height:900px !important;max-height:none !important;bottom:20px !important;right:20px !important}
.re21 .ai-dock *{font-size:15px}
`;
const PHASES = ['Received', 'Understand', 'Check', 'Prepare', 'Ask', 'Execute'];
async function install(p) {
  await p.addStyleTag({ content: OVERLAY_CSS });
  await p.evaluate(({ PHASES, TG, chat }) => {
    const s = document.createElement('div'); s.id = 'dv-steps'; s.innerHTML = PHASES.map((x, i) => `<span data-i="${i}">${i + 1} · ${x}</span>`).join(''); s.style.opacity = 0; document.body.appendChild(s);
    const c = document.createElement('div'); c.id = 'dv-cap'; c.style.opacity = 0; document.body.appendChild(c);
    const ph = document.createElement('div'); ph.id = 'dv-phone'; ph.style.opacity = 0;
    ph.innerHTML = `<div class="hd">Helm · Demo Broker 🤖<small>Client's Telegram view · bot</small></div><div class="ms"></div><div class="tag">SIMULATED TELEGRAM (local Bot API) · sample client</div>`; document.body.appendChild(ph);
    window.__mine = []; let seen = 0;
    window.__client = (t) => { const m = document.createElement('div'); m.className = 'm me'; m.textContent = t; ph.querySelector('.ms').appendChild(m); };
    setInterval(async () => { try { const r = (await (await fetch(TG + '/sent')).json()).filter((x) => String(x.chat) === chat); for (; seen < r.length; seen++) { const m = document.createElement('div'); m.className = 'm bot'; m.innerHTML = r[seen].text.replace(/\n/g, '<br>'); ph.querySelector('.ms').appendChild(m); } } catch {} }, 500);
  }, { PHASES, TG, chat: String(chat) });
}
const cap = (p, html, sub = 'Sample client data · live Helm app · live AI model') => p.evaluate(([h, s]) => { const c = document.getElementById('dv-cap'); c.innerHTML = h + (s ? `<small>${s}</small>` : ''); c.style.opacity = 1; }, [html, sub]);
const capOff = (p) => p.evaluate(() => { document.getElementById('dv-cap').style.opacity = 0; });
const phase = (p, i) => p.evaluate((i) => { const s = document.getElementById('dv-steps'); s.style.opacity = 1; s.querySelectorAll('span').forEach((e) => { const k = +e.dataset.i; e.className = k < i ? 'done' : k === i ? 'on' : ''; }); }, i);
const phone = (p, on) => p.evaluate((on) => { document.getElementById('dv-phone').style.opacity = on ? 1 : 0; }, on);
const slide = (p, html) => p.evaluate((h) => { let d = document.getElementById('dv-slide'); if (!d) { d = document.createElement('div'); d.id = 'dv-slide'; document.body.appendChild(d); } d.innerHTML = h; d.style.opacity = 1; }, html);
const slideOff = (p) => p.evaluate(() => { const d = document.getElementById('dv-slide'); if (d) d.style.opacity = 0; });
const W = (p, ms) => p.waitForTimeout(ms);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: V, size: { width: 1920, height: 1080 } } });
  // seed (off camera): fresh broker, approval mode off (turned on on camera), one listing, owner's public Telegram link
  await ctx.request.post(`${B}/v1/auth/dev-session`, { data: { email: `demo${n}@helm.local`, name: 'Demo Broker' } });
  await ctx.request.post(`${B}/v1/re/properties`, { data: { title: 'Marina Gate 2BR', area: 'Dubai Marina', priceAed: 2400000, beds: 2, kind: 'apartment', status: 'available' } });
  const link = (await (await ctx.request.post(`${B}/v1/agent/tools/lead_telegram_link/execute`, { data: { input: {} } })).json()).output.url;
  const hook = (id, text, first = 'Huda', last = 'Qasim') => ctx.request.post(`${B}/v1/re/webhooks/telegram`, { headers: { 'X-Telegram-Bot-Api-Secret-Token': 'demo-secret' }, data: { update_id: id, message: { message_id: id, date: 0, chat: { id: chat, type: 'private' }, from: { id: chat, first_name: first, last_name: last }, text } } });

  const p = await ctx.newPage(); t0 = Date.now();
  await p.goto(B + '/'); await install(p);
  // 0 · title
  await slide(p, `<h2>Create AI Agents Championship · Demo</h2><h1>Helm: an AI sales assistant<br>for real-estate brokers</h1><p>From new lead to booked viewing, with the broker approving every first message.</p><div class="foot">Real screen recording of the working prototype · sample data · simulated Telegram</div>`);
  mark('title'); await W(p, 6500);
  // 1 · problem
  await slide(p, `<h2>The problem</h2><div class="grid">
    <div class="card"><b>Leads arrive 24/7</b><span>Portals, Telegram, email and calls. Most come in after office hours.</span></div>
    <div class="card"><b>Slow replies lose deals</b><span>A client who waits hours has already called the next broker.</span></div>
    <div class="card"><b>Admin eats the day</b><span>Copying leads, scoring, matching listings and chasing follow-ups.</span></div>
    <div class="card"><b>But AI can't go rogue</b><span>Brokers need control over what is said to their clients.</span></div></div>
    <div class="foot">Who it's for: brokers and agents at small and mid-size real-estate agencies (Dubai first)</div>`);
  mark('problem'); await W(p, 8500);
  await slideOff(p);
  // 2 · oversight switch
  await p.getByText('Workspace management').first().click(); await W(p, 700);
  const ab = p.locator('[data-testid=ask-before-send]'); await ab.scrollIntoViewIfNeeded(); await W(p, 300);
  await cap(p, '<b class="k">Oversight</b> The broker turns on "Ask me before messaging a client".');
  await W(p, 1800); await ab.click(); mark('approval on'); await W(p, 2200);
  // 3 · received (Telegram)
  await p.getByText('Leads & Clients').first().click(); await W(p, 500);
  await phone(p, true); await phase(p, 0);
  await cap(p, '<b class="k">1 · Received</b> A new client taps the broker\'s Telegram link and presses Start.');
  await W(p, 1200); await p.evaluate(() => window.__client('/start')); await hook(n, '/start ' + link.split('start=')[1]); mark('telegram start');
  await W(p, 1200); await p.reload(); await install(p); await p.getByText('Leads & Clients').first().click(); await W(p, 400); await phone(p, true); await phase(p, 0);
  await p.evaluate(() => window.__client('/start'));
  await cap(p, '<b class="k">1 · Received</b> Helm creates the lead from Telegram and confirms the opt-in, with an AI disclosure.');
  await W(p, 3800);
  // 4 · understand/check/prepare/ask in chat
  await p.click('.ai-fab'); await W(p, 700);
  await cap(p, '<b class="k">Trigger</b> The broker adds the details in chat and runs the intake workflow (A1).');
  await p.locator('.ai-dock textarea').pressSequentially('run A1 for new Telegram lead: Huda Qasim, +971 54 902 1166, 2BR Dubai Marina, budget 2.5M, moving in March', { delay: 14 });
  await W(p, 300); await p.keyboard.press('Enter'); mark('A1 sent');
  const card = p.locator('[data-testid="workflow-run-card"]').last();
  await phase(p, 1); await cap(p, '<b class="k">2 · Understand</b> Matches the Telegram lead, adds the phone and needs, qualifies and scores it.');
  const ask = p.locator('[data-testid="ask-approval"]').last();
  for (let i = 0; i < 40 && !(await ask.isVisible().catch(() => false)); i++) await W(p, 250);
  mark('ask visible'); await W(p, 1800);
  await phase(p, 2); await cap(p, '<b class="k">3 · Check</b> Matches available listings (Marina Gate 2BR) and assigns an owner.'); await W(p, 3200);
  await phase(p, 3); await cap(p, '<b class="k">4 · Prepare</b> Writes the exact first reply and picks the channel the client opted into: Telegram.'); await ask.scrollIntoViewIfNeeded(); await W(p, 3600);
  await phase(p, 4); await cap(p, '<b class="k">5 · Ask</b> The agent stops. Nothing is sent until the broker reads the draft and approves.'); await W(p, 3800);
  await ask.getByRole('button', { name: 'Approve and send' }).click(); mark('approved');
  await phase(p, 5); await cap(p, '<b class="k">6 · Execute</b> Safety checks pass (consent, quiet hours, daily cap), it sends on Telegram and sets the next action.');
  await W(p, 4500);
  for (let i = 0; i < 20 && !/succeeded/i.test(await card.innerText().catch(() => '')); i++) await W(p, 250);
  await card.scrollIntoViewIfNeeded().catch(() => {}); mark('run done'); await W(p, 2200);
  // 5 · lead to deal: viewing
  await p.evaluate(() => { document.getElementById('dv-steps').style.opacity = 0; });
  await cap(p, '<b class="k">Lead → Deal</b> Next step in one line: book the viewing (A5). The lead moves to the "viewing" stage.');
  await p.locator('.ai-dock textarea').pressSequentially('run A5 for Huda Qasim', { delay: 20 }); await p.keyboard.press('Enter');
  await W(p, 5200); mark('A5');
  // 6 · limits: decline + STOP
  await phase(p, 4); await cap(p, '<b class="k">Limit</b> A second lead. The broker declines this draft, and nothing is sent to the client.');
  await p.locator('.ai-dock textarea').pressSequentially('run A1 for new email lead: Omar Khan, omar.k@example.com, villa in Arabian Ranches, budget 6M', { delay: 12 }); await p.keyboard.press('Enter');
  const ask2 = p.locator('[data-testid="ask-approval"]').last();
  for (let i = 0; i < 40; i++) { if ((await p.locator('[data-testid="ask-approval"]').count()) >= 1 && /Omar/.test(await ask2.innerText().catch(() => ''))) break; await W(p, 250); }
  await ask2.scrollIntoViewIfNeeded(); await W(p, 2200); await ask2.getByRole('button', { name: 'Decline' }).click(); mark('declined');
  await W(p, 3000);
  await cap(p, '<b class="k">Limit</b> The client replies STOP on Telegram. Helm opts them out and blocks every future automated message.');
  await p.evaluate(() => window.__client('STOP')); await hook(n + 1, 'STOP'); await W(p, 1200);
  await p.locator('.ai-dock textarea').pressSequentially('show audit trail for Huda Qasim', { delay: 18 }); await p.keyboard.press('Enter');
  await W(p, 4200); mark('audit');
  await p.evaluate(() => { document.getElementById('dv-steps').style.opacity = 0; });
  await cap(p, '<b class="k">Audit</b> Every step is logged: who acted (AI or human), what was checked, what was sent.'); await W(p, 3500);
  await p.locator('.ai-dock-mini[title=Close]').click({ timeout: 3000 }).catch(() => {}); await phone(p, false); await p.reload(); await install(p); await p.getByText('Leads & Clients').first().click(); await W(p, 600);
  await cap(p, '<b class="k">Result</b> The pipeline updates on its own: Huda is at viewing and opted out; Omar is waiting with nothing sent.'); mark('leads'); await W(p, 5500);
  // 7 · security + evidence slides
  await slide(p, `<h2>Security & trust: how it keeps you safe</h2><div class="grid">
    <div class="card"><b>Human approval</b><span>An Ask step before any client message. Decline means nothing is sent. Pause or take over any time.</span></div>
    <div class="card"><b>Automatic guardrails</b><span>Consent and STOP, quiet hours, daily cap, valid contact and open lead, checked on every send.</span></div>
    <div class="card"><b>Keys stay on the server</b><span>Never in the browser or chat. Signed Telegram links, secret-checked webhooks, owner-only data.</span></div>
    <div class="card"><b>Honest by design</b><span>AI disclosure on every message. Never shows "sent" without provider confirmation. Full audit trail.</span></div></div>
    <div class="foot">Personal data stays in your own Postgres database. No "fully secure" claim: limits are listed openly.</div>`);
  mark('security'); await W(p, 9000);
  await slide(p, `<h2>Evidence & limits</h2><div class="grid">
    <div class="card"><b>Measured</b><span>Automated checks run for this build: approval flow 11/11 · settings 18/18 · lead reset 29/29 · config errors 6/6. A1 reaches the Ask step in about 3 s.</span></div>
    <div class="card"><b>What broke and the fix</b><span>Chat waited 60 s on a paused workflow. It now hands over to the Approve card in about 3 s.</span></div>
    <div class="card"><b>Limits</b><span>Telegram is simulated in this video. WhatsApp and live voice need keys. Approval is by the person running the workflow.</span></div>
    <div class="card"><b>Cost per task (estimate)</b><span>One lead intake makes a few short LLM calls, about US$0.01 or less on Kilo/Groq pricing. To verify with billing.</span></div></div>`);
  mark('evidence'); await W(p, 9500);
  await slide(p, `<h2>Why it wins · try it</h2><p class="big">Reply in seconds, not hours.</p><p style="margin-top:14px">Helm does the busywork. The broker stays in control: every first message is approved, every step is audited.</p>
    <p style="margin-top:26px;font-size:24px;color:#C9A7F2">Next: WhatsApp Business, live voice agent (LiveKit), team approvals · Try it: [judge link]</p>
    <div class="foot">Benefit figures are estimates. Built: web app, API, Telegram, workflows A1–A14 / B1–B15. Planned: WhatsApp, voice.</div>`);
  mark('close'); await W(p, 8000);
  const path = await p.video().path(); await ctx.close(); await b.close();
  console.log('VIDEO', path); require('fs').writeFileSync(V + '/timeline.txt', LOG.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
