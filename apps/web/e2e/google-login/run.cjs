const { chromium } = require('playwright');
const S = (process.env.SHOTS || require('os').tmpdir()) + '/';
const results = []; const ok = (c, m) => { results.push(`${c ? 'PASS' : 'FAIL'}: ${m}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const pageErrors = []; p.on('pageerror', e => pageErrors.push(String(e)));
  let googleUrl = null, mode = 'approve';
  // Google's consent page is the only thing simulated: it sends the browser back to the redirect_uri like Google does.
  await ctx.route('**/v1/auth/google/start**', async r => {
    const resp = await r.fetch({ maxRedirects: 0 });
    googleUrl = new URL(resp.headers()['location']);
    const back = new URL(googleUrl.searchParams.get('redirect_uri'));
    if (mode === 'cancel') { back.searchParams.set('error', 'access_denied'); back.searchParams.set('error_description', 'You cancelled Google sign-in'); }
    else { back.searchParams.set('code', mode === 'badcode' ? 'bad-code' : 'good-code'); back.searchParams.set('state', googleUrl.searchParams.get('state')); }
    // Skip only Google's consent screen; the API's real response (incl. state cookie) is kept.
    await r.fulfill({ response: resp, headers: { ...resp.headers(), location: back.toString() } });
  });
  await p.goto('http://localhost:5173/'); await p.waitForSelector('.txl');
  ok(await p.isVisible('text=Tax clarity.'), '1. logged out: tax landing page shown');

  // Hero "Continue with Google"
  await p.click('.tx-hero-cta >> text=Continue with Google');
  await p.waitForSelector('.txw', { timeout: 15000 });
  const q = googleUrl.searchParams;
  ok(googleUrl.origin === 'https://accounts.google.com' && googleUrl.pathname === '/o/oauth2/v2/auth', '2. button sends browser to Google sign-in');
  ok(q.get('client_id') === 'e2e-test-client.apps.googleusercontent.com' && q.get('response_type') === 'code' && q.get('scope') === 'openid email profile', '3. client_id, response_type=code, scope=openid email profile');
  ok(q.get('redirect_uri') === 'http://localhost:5173/v1/auth/google/callback', '4. redirect_uri points back to this app');
  ok(q.get('code_challenge_method') === 'S256' && (q.get('code_challenge') || '').length >= 43 && (q.get('state') || '').length > 20 && q.get('nonce'), '5. PKCE S256 + state + nonce present');
  ok(new URL(p.url()).search === '', '6. landed on workspace with auth params cleaned from URL');
  ok(await p.isVisible('.tx-profile >> text=Priya Nair'), '7. workspace shows the Google user name (Priya Nair)');
  const cookies = await ctx.cookies();
  const sess = cookies.find(c => /session/i.test(c.name));
  ok(sess && sess.httpOnly, `8. httpOnly session cookie set (${sess && sess.name})`);
  ok(!cookies.find(c => c.name === 'helm_google_oauth_state'), '9. one-time OAuth state cookie cleared');
  await p.screenshot({ path: S + 'g1-after-google-login.png' });

  await p.reload(); await p.waitForSelector('.txw');
  ok(await p.isVisible('.tx-profile >> text=Priya Nair'), '10. still signed in after page reload');

  // Replay the same Google response (state already used) — must be refused.
  const replay = await ctx.request.get(`http://localhost:5173/v1/auth/google/callback?code=good-code&state=${q.get('state')}`, { maxRedirects: 0 });
  ok(replay.status() === 302 && /auth_error=.*expired/i.test(decodeURIComponent(replay.headers()['location'] || '')), '11. replayed state refused (single-use)');

  await p.click('.tx-profile >> text=Sign out'); await p.waitForSelector('.txl');
  const me = await ctx.request.get('http://localhost:5173/v1/me');
  ok(me.status() === 401, '12. sign out returns to landing and /v1/me is 401');

  // Cancel at Google → back on landing with a message.
  mode = 'cancel';
  await p.click('.tx-cta >> text=Continue with Google'); await p.waitForSelector('.txl'); await p.waitForTimeout(800);
  const body1 = await p.textContent('body');
  ok(/cancelled Google sign-in/i.test(body1), '13. cancel at Google: landing shows the reason');
  await p.screenshot({ path: S + 'g2-cancelled.png' });

  // Bad code from Google → token exchange fails → not signed in.
  mode = 'badcode';
  await p.goto('http://localhost:5173/'); await p.click('text=Log in'); await p.click('.tx-modal >> text=Continue with Google');
  await p.waitForTimeout(2500);
  const me2 = await ctx.request.get('http://localhost:5173/v1/me');
  ok(me2.status() === 401, '14a. bad code from Google: no session created');
  ok(await p.isVisible('.txl') && /Bad code/.test(await p.textContent('body')) && new URL(p.url()).pathname === '/', `14b. bad code: back on landing with the error shown (ended on ${p.url()})`);
  await p.screenshot({ path: S + 'g3-badcode.png' });

  // Modal button, happy path again.
  mode = 'approve';
  await p.goto('http://localhost:5173/'); await p.waitForSelector('.txl'); await p.click('text=Log in'); await p.click('.tx-modal >> text=Continue with Google');
  await p.waitForSelector('.txw', { timeout: 15000 });
  ok(await p.isVisible('.tx-profile >> text=Priya Nair'), '15. login modal Google button signs in too');
  ok(pageErrors.length === 0, `16. no page errors ${pageErrors.join(' | ')}`);
  console.log(results.join('\n'));
  await b.close();
})().catch(e => { console.log(results.join('\n')); console.error('ERROR', e.message); process.exit(1); });
