# Google sign-in end-to-end test

Real API + Postgres + web + Chromium. Only Google itself is stubbed: `fake-google.mjs` answers the
token and userinfo calls, and `run.cjs` skips Google's consent screen by sending the browser straight
to the callback with a code. Real Google sign-in still needs real OAuth keys and a human account.

1. API env: `GOOGLE_CLIENT_ID=e2e-test-client.apps.googleusercontent.com`, `GOOGLE_CLIENT_SECRET=e2e-test-secret`,
   `GOOGLE_OAUTH_REDIRECT_URL=http://localhost:5173/v1/auth/google/callback`, `APP_WEB_URL=http://localhost:5173`, `DATABASE_URL=...`
2. API: `FAKE_LOG=/tmp/fake.log NODE_OPTIONS="--import $PWD/apps/web/e2e/google-login/fake-google.mjs" npx tsx src/index.ts` (from apps/api)
3. Web: `npx vite --port 5173` (from apps/web)
4. `node apps/web/e2e/google-login/run.cjs` → 17 PASS lines expected.
