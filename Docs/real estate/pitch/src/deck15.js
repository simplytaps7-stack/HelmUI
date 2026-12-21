const pptxgen = require('pptxgenjs'); const sharp = require('sharp');
const SK = '/root/.claude/skills/synced/2c85cb3a-8697-4558-91b2-98284462a282_9f722545-b2cb-47cb-a9eb-44b2838b879f/pptx';
const { applyTheme } = require(SK + '/scripts/apply_theme.js');
const SS = '/home/user/HelmUI/Docs/real estate/screenshots/';
const OUT = '/home/user/HelmUI/Docs/real estate/pitch/Helm_pitch_deck.pptx';
const THEME = { name: 'Helm Plum', headFontFace: 'Cambria', bodyFontFace: 'Calibri',
  colors: { dk1: '1C1A1F', lt1: 'FFFFFF', dk2: '4B3553', lt2: 'F3EEF6', accent1: '6E4A7E', accent2: 'C9A7D8', accent3: '2F7D5B', accent4: 'B5543F', accent5: '8C8494', accent6: 'E9DDF0', hlink: '6E4A7E', folHlink: '4B3553' } };
const H = THEME.colors;
const pres = new pptxgen(); pres.layout = 'LAYOUT_16x9'; pres.title = 'Helm AI Sales Workforce - Pitch'; pres.author = 'Helm';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
pres.defineSlideMaster({ title: 'DARK', background: { color: C.text2 }, objects: [
  { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 1.5, w: 8.8, h: 1.4, fontSize: 40, bold: true, color: C.background1, valign: 'bottom' }, text: '' } },
  { placeholder: { options: { name: 'body', type: 'body', x: 0.6, y: 3.0, w: 8.8, h: 1.2, fontSize: 16, color: C.accent6, valign: 'top' }, text: '' } } ] });
pres.defineSlideMaster({ title: 'CONTENT', background: { color: C.background1 }, slideNumber: { x: 9.2, y: 5.25, w: 0.5, h: 0.25, fontSize: 10, color: C.accent5 }, objects: [
  { text: { text: 'Helm · AI sales workforce', options: { x: 0.5, y: 5.25, w: 4, h: 0.25, fontSize: 10, color: C.accent5, margin: 0 } } },
  { placeholder: { options: { name: 'title', type: 'title', x: 0.5, y: 0.3, w: 9, h: 0.7, fontSize: 28, bold: true, color: C.text2, valign: 'middle', margin: 0 }, text: '' } } ] });

const imgs = {};
async function img(name, maxW = 1600) { const b = await sharp(name.startsWith('/') ? name : SS + name).resize({ width: maxW, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer(); const m = await sharp(b).metadata(); return { data: 'image/jpeg;base64,' + b.toString('base64'), ar: m.width / m.height }; }
// place image fit inside box, centred
function put(s, im, x, y, w, h, alt) { let iw = w, ih = w / im.ar; if (ih > h) { ih = h; iw = h * im.ar; }
  const ix = x + (w - iw) / 2, iy = y + (h - ih) / 2;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: ix - 0.04, y: iy - 0.04, w: iw + 0.08, h: ih + 0.08, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.accent6, width: 1 }, shadow: { type: 'outer', blur: 6, offset: 2, angle: 90, color: '000000', opacity: 0.18 }, objectName: 'frame' });
  s.addImage({ data: im.data, x: ix, y: iy, w: iw, h: ih, altText: alt }); }
const T = (s, t) => s.addText(t, { placeholder: 'title' });
// numbered how-to steps; motif = plum number circles
function steps(s, items, x, y, w, gap = 0.62, fs = 14) { items.forEach((it, i) => { const yy = y + i * gap;
  s.addShape(pres.shapes.OVAL, { x, y: yy, w: 0.36, h: 0.36, fill: { color: C.accent1 }, objectName: 'num' + i });
  s.addText(String(i + 1), { x, y: yy, w: 0.36, h: 0.36, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  s.addText(it, { x: x + 0.5, y: yy - 0.06, w: w - 0.5, h: gap, fontSize: fs, color: C.text1, valign: 'top', margin: 0, isTextBox: true }); }); }
const note = (s, t, x, y, w, h) => { s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: C.background2 }, objectName: 'note' });
  s.addText(t, { x: x + 0.15, y, w: w - 0.3, h, fontSize: 12, italic: true, color: C.text2, valign: 'middle', margin: 0, isTextBox: true }); };
const code = (t) => ({ text: t, options: { fontFace: 'Courier New', color: C.accent1, bold: true } });

const VID = '/home/user/HelmUI/Docs/real estate/pitch/Helm_demo_2min.mp4';
const head = (s, t, sub) => { T(s, t); if (sub) s.addText(sub, { x: 0.5, y: 0.95, w: 9, h: 0.35, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true }); };
const box = (s, x, y, w, h, title, lines, dark, fs = 12) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: dark ? C.accent1 : C.background2 }, objectName: 'box' });
  s.addText(title, { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: 0.35, fontSize: 14, bold: true, color: dark ? C.background1 : C.text2, margin: 0, isTextBox: true });
  s.addText(lines.map((l, i) => ({ text: l, options: { bullet: true, breakLine: i < lines.length - 1 } })), { x: x + 0.15, y: y + 0.45, w: w - 0.3, h: h - 0.55, fontSize: fs, color: dark ? C.background1 : C.text1, valign: 'top', paraSpaceAfter: 3, margin: 0, isTextBox: true }); };
const tagLbl = (s, t, x, y, w, color) => { s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.28, rectRadius: 0.14, fill: { color: color || C.accent4 }, objectName: 'tag' });
  s.addText(t, { x, y, w, h: 0.28, fontSize: 10, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true }); };
const stat = (s, x, y, w, n, l, lbl) => { s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 1.25, rectRadius: 0.08, fill: { color: C.background2 }, objectName: 'stat' });
  s.addText(n, { x, y: y + 0.08, w, h: 0.6, fontSize: 28, bold: true, fontFace: 'Cambria', color: C.accent1, align: 'center', margin: 0, isTextBox: true });
  s.addText(l, { x: x + 0.1, y: y + 0.66, w: w - 0.2, h: 0.5, fontSize: 11, color: C.text1, align: 'center', margin: 0, isTextBox: true });
  if (lbl) tagLbl(s, lbl, x + w - 0.95, y - 0.12, 0.9, lbl === 'MEASURED' ? C.accent3 : C.accent4); };
const fill = (s, t, x, y, w, h) => { s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: C.background1 }, line: { color: C.accent4, width: 1.5, dashType: 'dash' }, objectName: 'todo' });
  s.addText(t, { x: x + 0.15, y, w: w - 0.3, h, fontSize: 12, italic: true, color: C.accent4, valign: 'middle', margin: 0, isTextBox: true }); };


const PF = '/tmp/claude-0/s/536772759777/scratchpad/pf/';
// small "maps to" label: Canvas / Agent Card sections this slide answers
const maps = (s, t) => s.addText(t, { x: 5.2, y: 0.08, w: 4.6, h: 0.22, fontSize: 9, color: C.accent5, align: 'right', margin: 0, isTextBox: true });
const para = (s, t, x, y, w, h, fs = 13, opts = {}) => s.addText(t, { x, y, w, h, fontSize: fs, color: C.text1, valign: 'top', margin: 0, isTextBox: true, ...opts });

(async () => {
  let s;
  // 1 · Intro to the AI agent concept
  s = pres.addSlide({ masterName: 'DARK' });
  s.addText('Helm: an AI sales agent for real-estate brokers', { placeholder: 'title' });
  s.addText('Defined task: turn every new property enquiry into a qualified lead with a broker-approved first reply and a booked viewing.', { placeholder: 'body' });
  s.addText('Receive the goal → decide the steps → use tools and data → act → return a result, with a human approving before any client is messaged.', { x: 0.6, y: 4.25, w: 8.8, h: 0.6, fontSize: 13, italic: true, color: C.accent2, margin: 0, isTextBox: true });
  s.addText('Canvas: Solution · Agent Card: Defined task', { x: 0.6, y: 5.1, w: 8.8, h: 0.3, fontSize: 10, color: C.accent2, margin: 0, isTextBox: true });
  s.addNotes('Hi, I am [name]. Helm is an AI sales agent for real-estate brokers. Its job is simple: every new enquiry becomes a qualified lead with a first reply the broker approved, and then a booked viewing. It is an agent, not a chatbot: it receives the goal, decides the steps, uses tools and data, acts, and shows the result, but it asks before it messages a client.');

  // 2 · Problem and solution
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Problem and solution', 'Leads arrive 24/7; brokers answer when they can'); maps(s, 'Canvas: Problem · Ideal customer persona · Solution');
  box(s, 0.5, 1.45, 2.95, 3.6, 'Problem', ['Enquiries come in on portals, Telegram, email and calls, many after hours', 'Slow first replies lose the client to the next broker', 'Hours a day go on copying leads, scoring, matching listings and chasing follow-ups', 'Generic AI bots answer clients with no broker control'], false, 12);
  box(s, 3.55, 1.45, 2.95, 3.6, 'Ideal customer persona', ['Sara, an independent broker or team lead at a 3–20 agent Dubai agency', 'Runs on her phone; 20–60 enquiries a week (persona, to validate in interviews)', 'Wants speed without losing control of what is said to her clients'], false, 12);
  box(s, 6.6, 1.45, 2.9, 3.6, 'Solution', ['Helm receives the lead, qualifies and scores it, matches stock and drafts the reply', 'The broker approves in chat with one tap; Helm sends and sets the next step', 'Follow-ups and viewings run as guardrailed workflows'], true, 12);
  s.addNotes('The problem: enquiries arrive all day and night, across channels. The broker who answers first usually wins, but brokers spend their day on admin. Our customer is Sara, an independent broker or a small-team lead in Dubai who works from her phone. Helm does the busywork, and Sara keeps the final say.');

  // 3 · Target market & opportunity
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Target market & opportunity', 'Start in Dubai, then the GCC'); maps(s, 'Canvas: Market opportunity · Target audience');
  stat(s, 0.5, 1.6, 2.9, 'Dubai', 'Beachhead: brokers and agents at small and mid-size agencies', 'ESTIMATE');
  stat(s, 3.55, 1.6, 2.9, '20k+', 'Registered brokers in Dubai, to verify with Dubai Land Department / RERA data', 'ESTIMATE');
  stat(s, 6.6, 1.6, 2.9, 'US$290k', 'ARR at 500 seats × US$49/month: an illustrative first-year target', 'ESTIMATE');
  box(s, 0.5, 3.1, 4.45, 1.95, 'Target audience', ['Primary: independent brokers and team leads (3–20 agents)', 'Secondary: brokerage owners who need oversight across agents', 'Later: developers’ sales teams and GCC markets'], false, 12);
  fill(s, 'TO FILL before submission: market size with a cited source (e.g. DLD broker registry, portal lead volumes), plus 3–5 broker interview quotes that confirm the pain.', 5.1, 3.1, 4.4, 1.95);
  s.addNotes('We start in Dubai, a dense, lead-driven, mobile-first market. All market numbers on this slide are estimates and are labelled as such. The illustrative target is 500 paying seats in year one. Next we add cited market data and interview quotes.');

  // 4 · Unique value proposition
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Unique value proposition', 'Speed of an AI, control of the broker'); maps(s, 'Canvas: Key differentiators');
  const diffs = [['Approval-first', 'An Ask step shows the exact draft; nothing reaches a client until the broker approves'], ['Lead → deal, not chat', '29 ready workflows (A1–A14 agent, B1–B15 broker): intake, matching, viewings, follow-ups, stale deals'], ['Guardrails on every send', 'Consent and STOP, quiet hours, daily cap, valid contact and open lead, with an AI disclosure on every message'], ['Audit and honesty', 'Every step is logged; “sent” only after the provider confirms; errors shown in plain words'], ['Works where brokers are', 'Chat-driven workspace on web and phone; Telegram and Gmail channels; CRM adapters'], ['Resilient AI', 'Main model with automatic fallback to a second provider; scripted replies if AI is off']];
  diffs.forEach(([t, d], i) => box(s, 0.5 + (i % 3) * 3.05, 1.45 + Math.floor(i / 3) * 1.85, 2.9, 1.7, t, [d], i === 0, 11));
  s.addNotes('Why Helm: it is approval-first, so the broker never loses control. It covers the whole lead-to-deal path with 29 workflows, not just a chatbot. Every send passes guardrails and carries an AI disclosure. Everything is audited, and the AI has a fallback provider.');

  // 5 · Founders' story
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Founders’ story', 'Why we are building this'); maps(s, 'Canvas: Team');
  fill(s, 'TO FILL: your story in 3 lines. What you saw in real estate (or with brokers you know), the moment you decided to build Helm, and why you are the right person to solve it.', 0.5, 1.5, 9, 1.6);
  fill(s, 'TO FILL: photo + name + one-line background (e.g. years in property / software, relevant wins).', 0.5, 3.3, 4.4, 1.6);
  fill(s, 'TO FILL: proof of founder–market fit (brokers you have spoken to, pilots offered, letters of intent).', 5.1, 3.3, 4.4, 1.6);
  s.addNotes('[Tell your own story here: what you saw, why it matters to you, and why you can win. About 20 seconds.]');

  // 6 · Key team members
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Key team members', 'Who builds, sells and supports Helm'); maps(s, 'Canvas: Team · Key partners');
  ['Founder / product', 'Engineering', 'Sales / broker success', 'Advisor (real estate)'].forEach((r, i) => fill(s, `TO FILL: ${r}: name, photo, one-line background`, 0.5 + (i % 2) * 4.6, 1.5 + Math.floor(i / 2) * 1.75, 4.4, 1.55));
  s.addNotes('[Introduce each team member in one line. If you are a solo founder, say so and name the advisors or partners who support you.]');

  // 7 · How the AI agent works (video)
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'How the AI agent works', 'Trigger → six steps → observable result (demo video, 1:55)'); maps(s, 'Agent Card: Trigger · Workflow · Shape · Human approval points');
  const ph = ['Received', 'Understand', 'Check', 'Prepare', 'Ask', 'Execute'];
  const pd = ['Telegram Start or chat command creates the lead (dedupe)', 'Qualify + score (0–100), stage and next action', 'Match listings, assign owner, guardrails', 'Draft the exact reply on the opted-in channel', 'Broker approves or declines in chat', 'Send, log, set next action; book viewing (A5)'];
  ph.forEach((p, i) => { const x = 0.5 + i * 1.52; s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.4, w: 1.42, h: 1.25, rectRadius: 0.08, fill: { color: i === 4 ? C.accent4 : C.accent1 }, objectName: 'phase' + i });
    s.addText(`${i + 1} · ${p}`, { x: x + 0.06, y: 1.44, w: 1.3, h: 0.3, fontSize: 11, bold: true, color: C.background1, margin: 0, isTextBox: true });
    s.addText(pd[i], { x: x + 0.06, y: 1.76, w: 1.3, h: 0.85, fontSize: 9, color: C.background1, valign: 'top', margin: 0, isTextBox: true }); });
  const cover = await img(PF + 'f44.png', 1600);
  s.addMedia({ type: 'video', path: VID, x: 0.5, y: 2.8, w: 4.4, h: 2.475, cover: cover.data });
  box(s, 5.1, 2.8, 4.4, 2.35, 'Minimum working prototype: 5 checks', ['1 Real task triggered: client starts on Telegram, broker runs A1 in chat', '2 Meaningful decision: score, stage, channel, listing match', '3 Tools + data used: lead DB, inventory, guardrails, Telegram API', '4 Observable result: reply on the client’s phone, pipeline updated', '5 Oversight + limits: Approve/Decline, STOP opt-out, audit trail'], false, 10);
  s.addNotes('[Play the 2-minute demo here.] The trigger is a client pressing Start on the broker’s Telegram link, or the broker typing a command. Helm runs six steps: Received, Understand, Check, Prepare, Ask, Execute. Ask is the human approval point. The video shows all five prototype checks.');

  // 8 · Technical architecture & stack
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Technical architecture & stack', 'One TypeScript stack, self-hostable'); maps(s, 'Agent Card: Tools and integrations · Data sources');
  const layers = [['Web app', 'React 19 + Vite workspace, chat dock, live workflow cards (web, phone browser)'], ['API + agent', 'Express / TypeScript, zod validation, tool registry, workflow engine with approval steps'], ['Worker', 'Follow-ups, SLA checks, Telegram polling, digests on schedule'], ['Data', 'PostgreSQL 16 + Drizzle (leads, listings, deals, calendar, audit log)']];
  layers.forEach(([t, d], i) => { s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 1.45 + i * 0.92, w: 4.5, h: 0.82, rectRadius: 0.08, fill: { color: i === 1 ? C.accent1 : C.background2 }, objectName: 'layer' + i });
    s.addText([{ text: t + '  ', options: { bold: true } }, { text: d }], { x: 0.65, y: 1.45 + i * 0.92, w: 4.25, h: 0.82, fontSize: 11, color: i === 1 ? C.background1 : C.text1, valign: 'middle', margin: 0, isTextBox: true }); });
  box(s, 5.2, 1.45, 4.3, 1.75, 'Tools and integrations', ['LLM: Kilo (main) → Groq (fallback); Groq Whisper speech-to-text', 'Channels: Telegram Bot API, Gmail via Composio; WhatsApp + LiveKit voice ready, need keys', 'CRM adapters: HubSpot, Salesforce, Zoho; Web Push'], false, 10.5);
  box(s, 5.2, 3.3, 4.3, 1.75, 'Data sources', ['Leads and enquiry text, listings inventory, calendar and viewings', 'Activity / audit log and owner settings (guardrails, approval mode)', 'Runs on Docker or a phone (Termux) with a tunnel'], false, 10.5);
  s.addNotes('Helm is one TypeScript stack: a React web app, an Express API with a tool registry and a workflow engine, a background worker and Postgres. The AI has a main model and a fallback. Channels are Telegram and Gmail today, with WhatsApp and live voice ready for keys.');

  // 9 · Security, privacy & responsible AI
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Security, privacy & responsible AI', 'How client data is handled'); maps(s, 'Agent Card: Data handling');
  box(s, 0.5, 1.45, 4.45, 1.75, 'Data stays with the broker', ['Leads live in the broker’s own Postgres; owner-only access with role checks', 'Raw Telegram chat IDs never exposed by the API', 'Errors shown in the app are scrubbed of SQL, keys and user data'], false, 11);
  box(s, 5.05, 1.45, 4.45, 1.75, 'Secrets', ['API keys only in server environment; never in browser, chat or git', 'Signed Telegram opt-in links (forged links refused)', 'Webhooks verified with a secret header; replays ignored'], false, 11);
  box(s, 0.5, 3.3, 4.45, 1.75, 'Responsible AI', ['AI disclosure and STOP line on every client message', 'Consent and opt-out respected instantly; quiet hours and daily caps', 'Never shows “sent” unless the provider confirmed it'], false, 11);
  box(s, 5.05, 3.3, 4.45, 1.75, 'Honest limits', ['No “fully secure” claim; no external pen-test yet', 'LLM sees lead text needed to draft (name, need, budget)', 'Approval is by the person running the workflow (no 2-person rule yet)'], true, 11);
  s.addNotes('Client data stays in the broker’s own database with owner-only access. Keys never leave the server. Telegram links are signed and webhooks are verified. Every message says it is from an AI and offers STOP. We list the limits openly: no external security audit yet.');

  // 10 · Human oversight & escalation
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Human oversight & escalation', 'The broker stays in charge'); maps(s, 'Agent Card: Human approval points · When unsure or it fails');
  put(s, await img(PF + 'f50.png', 1600), 0.5, 1.45, 4.6, 2.6, 'Approved reply sent to the client on Telegram, workflow card in chat');
  box(s, 5.3, 1.45, 4.2, 1.85, 'Human approval points', ['Ask step before the first client message (approval mode)', 'Pause all automation, or pause AI per lead / take over', 'Exceptions (commission, deal) need approve/reject (B14)'], false, 11);
  box(s, 5.3, 3.4, 4.2, 1.65, 'When unsure or it fails', ['Unknown send outcome: never retried, flagged for a person', 'Missing key: “not configured”, never a fake success', 'SLA breach and high-value leads escalate to the owner (B3, B5)'], false, 11);
  s.addNotes('Oversight is built in. The Ask step means a person reads every first message. The broker can pause everything, or take over a single lead. When Helm is unsure, it does not guess: unknown outcomes are flagged and never retried, and missing keys show as not configured.');

  // 11 · Performance metrics & efficiency
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Performance metrics & efficiency', 'Measured on the prototype vs estimated in the field'); maps(s, 'Agent Card: Limitations · Cost per task');
  stat(s, 0.5, 1.55, 2.1, '~3 s', 'A1 from trigger to the Ask step (demo stack)', 'MEASURED');
  stat(s, 2.75, 1.55, 2.1, '11/11', 'Approval-flow automated checks', 'MEASURED');
  stat(s, 5.0, 1.55, 2.1, '18 · 29 · 6', 'Settings · reset · config-error checks passing', 'MEASURED');
  stat(s, 7.25, 1.55, 2.25, '≤ US$0.01', 'LLM cost per lead intake (few short calls)', 'ESTIMATE');
  box(s, 0.5, 3.05, 4.45, 2.0, 'Efficiency (to measure with pilots)', ['First reply: hours → minutes, gated by broker approval', 'Admin per lead: scoring, matching, logging done automatically', 'Pilot KPIs: reply time, viewings booked, hours saved'], false, 11);
  box(s, 5.05, 3.05, 4.45, 2.0, 'Limitations', ['Telegram in the demo is simulated; WhatsApp and live voice need keys', 'Lead parsing works best on short structured text', 'One live Gmail check fails without a connected account (reported, not faked)'], true, 11);
  s.addNotes('What we measured: about three seconds from trigger to the approval step, and the automated test suites shown. What we estimate: about a cent of AI cost per lead. Field efficiency gains are to be measured with pilot brokers. The limits are on the right.');

  // 12 · Revenue model & profitability
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Revenue model & profitability', 'Per-seat SaaS with usage pass-through (all prices ESTIMATE)'); maps(s, 'Canvas: Commercial model · Business model & sustainability · Agent Card: Cost per task');
  [['Agent', 'US$49 / month', 'One broker, Telegram + email, all A-workflows, approval mode'], ['Team', 'US$299 / month', 'Up to 10 seats, broker workflows B1–B15, oversight dashboard'], ['Brokerage', 'Custom', 'CRM sync, WhatsApp / voice, SSO, onboarding']].forEach(([t, p, d], i) => {
    const x = 0.5 + i * 3.05; s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.45, w: 2.9, h: 1.75, rectRadius: 0.08, fill: { color: i === 1 ? C.accent1 : C.background2 }, objectName: 'tier' + i });
    s.addText(t, { x: x + 0.15, y: 1.52, w: 2.6, h: 0.32, fontSize: 14, bold: true, color: i === 1 ? C.background1 : C.text2, margin: 0, isTextBox: true });
    s.addText(p, { x: x + 0.15, y: 1.86, w: 2.6, h: 0.42, fontSize: 20, bold: true, fontFace: 'Cambria', color: i === 1 ? C.background1 : C.accent1, margin: 0, isTextBox: true });
    s.addText(d, { x: x + 0.15, y: 2.32, w: 2.6, h: 0.8, fontSize: 10.5, color: i === 1 ? C.background1 : C.text1, valign: 'top', margin: 0, isTextBox: true }); });
  box(s, 0.5, 3.35, 4.45, 1.7, 'Operational & agent model', ['Cost per task: LLM ≈ US$0.01 per intake; messaging at provider cost, passed through', 'Hosting: one small server per few hundred seats (ESTIMATE)', 'Gross margin target above 80% (ESTIMATE)'], false, 11);
  box(s, 5.05, 3.35, 4.45, 1.7, 'Sustainability', ['Value is one extra deal a year per broker, far above the seat price', 'Usage-based messaging keeps margins safe at scale', 'Self-host option for larger brokerages'], false, 11);
  s.addNotes('We charge per seat, with messaging passed through at cost. The prices are estimates we will test with pilots. AI cost per lead is about a cent, so margins stay high. One extra closed deal a year pays for the tool many times over.');

  // 13 · Go-to-market plan
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Go-to-market plan', 'Land with brokers, expand to brokerages'); maps(s, 'Canvas: Channels · Customer relationships');
  steps(s, ['Weeks 0–4: 5 design-partner brokers in Dubai, free pilot, measure reply time and viewings booked', 'Months 2–3: case studies; paid Agent plan; referral credit broker-to-broker', 'Months 3–6: team plan for agencies; partner with broker trainers and agency networks', 'Months 6–12: CRM marketplace listings (HubSpot, Zoho); expand to Abu Dhabi and the GCC'], 0.5, 1.5, 5.6, 0.85, 12);
  box(s, 6.3, 1.45, 3.2, 3.6, 'Why it spreads', ['Brokers share tools inside agencies and WhatsApp/Telegram groups', 'A visible win: “answered in minutes” on every lead', 'Approval mode lowers the trust barrier for first use'], true, 11);
  s.addNotes('We start with five design-partner brokers in Dubai and measure results. Then we publish case studies, launch the paid plan, and grow through referrals and agency teams, before expanding across the GCC.');

  // 14 · Roadmap & milestones
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Roadmap & milestones', 'Built vs planned'); maps(s, 'Canvas: Key partners & scale · Agent Card: Built and planned');
  box(s, 0.5, 1.45, 4.45, 3.6, 'Built (working prototype)', ['Lead workspace (agent + broker), chat with live workflow cards', 'Approval mode: Received → Understand → Check → Prepare → Ask → Execute', '29 lead workflows; guardrails; audit trail; god’s-eye map', 'Telegram channel, Gmail, voice-note transcription, AI fallback', 'In-app error reports; Docker and phone (Termux) deploy'], false, 11);
  box(s, 5.05, 1.45, 4.45, 2.2, 'Planned', ['Q1: WhatsApp Business (Meta template approval), team approval rules', 'Q2: live voice agent (LiveKit), portal lead imports', 'Q3: pilot results, GCC languages (Arabic), SOC 2-style controls'], true, 11);
  box(s, 5.05, 3.75, 4.45, 1.3, 'Key partners', ['Messaging: Telegram, Meta WhatsApp, Twilio · AI: Kilo, Groq', 'Distribution: broker networks, CRM marketplaces'], false, 10.5);
  s.addNotes('Here is what is built today and what is next. The prototype covers the full lead workflow with approval mode, Telegram and Gmail. Next come WhatsApp, live voice and pilot results.');

  // 15 · Competitive landscape
  s = pres.addSlide({ masterName: 'CONTENT' }); head(s, 'Competitive landscape', 'Where Helm fits'); maps(s, 'Canvas: Current solutions · Competitors');
  const hdr = (t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: '6E4A7E' } } });
  const rows = [[hdr(''), hdr('Answers in minutes'), hdr('Broker approves'), hdr('Lead → deal workflows'), hdr('Guardrails + audit')],
    ['Manual: phone, WhatsApp, spreadsheets', 'No', 'Yes', 'No', 'No'],
    ['General CRMs (HubSpot, Salesforce, Zoho)', 'Partly (rules)', 'Partly', 'Generic', 'Partly'],
    ['Real-estate CRMs', 'Partly', 'Partly', 'Yes', 'Partly'],
    ['Generic AI chatbots', 'Yes', 'No', 'No', 'No'],
    [{ text: 'Helm', options: { bold: true } }, { text: 'Yes', options: { bold: true } }, { text: 'Yes (Ask step)', options: { bold: true } }, { text: 'Yes (29)', options: { bold: true } }, { text: 'Yes', options: { bold: true } }]];
  s.addTable(rows, { x: 0.5, y: 1.45, w: 9, colW: [2.8, 1.55, 1.55, 1.55, 1.55], fontSize: 11, color: '1C1A1F', border: { type: 'solid', pt: 0.5, color: 'E9DDF0' }, rowH: 0.42 });
  s.addText('Comparison is our own assessment of typical setups, not a feature audit of named products. Next: thank you. Try it: [judge link] · Demo: [video link]', { x: 0.5, y: 4.55, w: 9, h: 0.5, fontSize: 11, italic: true, color: C.accent1, margin: 0, isTextBox: true });
  s.addNotes('Today brokers use phones and spreadsheets, generic CRMs, or chatbots. CRMs are not fast, and chatbots are not controlled. Helm is fast and approval-first, built for lead-to-deal. Thank you. The link to try it is on screen.');

  await pres.writeFile({ fileName: OUT }); await applyTheme(OUT, THEME); console.log('wrote', OUT);
})();
