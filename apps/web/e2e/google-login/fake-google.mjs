// Test-only: stands in for Google's token + userinfo servers. Records what the API sent.
import { appendFileSync } from 'node:fs';
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.startsWith('https://oauth2.googleapis.com/token')) {
    const body = new URLSearchParams(String(init.body));
    appendFileSync(process.env.FAKE_LOG, JSON.stringify({ token: Object.fromEntries(body) }) + '\n');
    if (body.get('code') !== 'good-code' || !body.get('code_verifier')) return new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Bad code' }), { status: 400 });
    return new Response(JSON.stringify({ access_token: 'fake-access', expires_in: 3600, scope: 'openid email profile', token_type: 'Bearer' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url.startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
    return new Response(JSON.stringify({ sub: 'google-sub-123', email: 'priya.ca@example.com', email_verified: true, name: 'Priya Nair', picture: '' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return real(input, init);
};
