#!/data/data/com.termux/files/usr/bin/bash
# Run HelmUI on an Android phone in Termux and print a public https link (Cloudflare quick tunnel).
# Usage (inside the HelmUI folder in Termux):  bash scripts/termux-deploy.sh        stop:  bash scripts/termux-deploy.sh stop
# shortcut: quick-tunnel links change on every start and live only while the phone and Termux stay on; use a named Cloudflare tunnel + your domain for a fixed link.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD; LOG=$ROOT/logs/termux; mkdir -p "$LOG"
PGDATA=$PREFIX/var/lib/postgresql
fail() { echo "ERROR: $*" >&2; exit 1; }

if [ "${1:-}" = "stop" ]; then
  for f in "$LOG"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done
  pg_ctl -D "$PGDATA" stop -m fast >/dev/null 2>&1 || true
  termux-wake-unlock 2>/dev/null || true; echo "stopped"; exit 0
fi

[ -n "${PREFIX:-}" ] && [ -d "$PREFIX" ] || fail "run this inside Termux"
[ -f apps/api/.env ] || fail "apps/api/.env is missing. Copy your .env from the PC into $ROOT/apps/api/.env (keys stay on the phone, never commit it)"

echo "== 1/6 packages"
pkg install -y nodejs-lts postgresql cloudflared git >/dev/null
command -v pnpm >/dev/null || npm install -g pnpm@10.15.0 >/dev/null

echo "== 2/6 database"
[ -d "$PGDATA/base" ] || initdb "$PGDATA" >/dev/null
pg_ctl -D "$PGDATA" status >/dev/null 2>&1 || pg_ctl -D "$PGDATA" -l "$LOG/postgres.log" start >/dev/null
for i in $(seq 20); do pg_isready -q -h 127.0.0.1 && break; sleep 1; done
pg_isready -q -h 127.0.0.1 || fail "postgres did not start, see $LOG/postgres.log"
psql -h 127.0.0.1 -d postgres -tAc "select 1 from pg_database where datname='helm'" | grep -q 1 || createdb -h 127.0.0.1 helm
export DATABASE_URL="postgres://$(whoami)@127.0.0.1:5432/helm"

echo "== 3/6 install + build (first run takes a while)"
pnpm install --filter @helm/api... --filter @helm/web... >"$LOG/install.log" 2>&1 || fail "pnpm install failed, see $LOG/install.log"
pnpm --filter @helm/web build >"$LOG/build.log" 2>&1 || fail "web build failed, see $LOG/build.log"

echo "== 4/6 public link"
termux-wake-lock 2>/dev/null || true  # keep running with the screen off
[ -f "$LOG/tunnel.pid" ] && kill "$(cat "$LOG/tunnel.pid")" 2>/dev/null || true
nohup cloudflared tunnel --no-autoupdate --url http://127.0.0.1:4173 >"$LOG/tunnel.log" 2>&1 & echo $! >"$LOG/tunnel.pid"
URL=""; for i in $(seq 40); do URL=$(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOG/tunnel.log" | head -1 || true); [ -n "$URL" ] && break; sleep 1; done
[ -n "$URL" ] || fail "no tunnel link, see $LOG/tunnel.log"

echo "== 5/6 api + worker + web"
# Exported values win over apps/api/.env (dotenv never overrides), so the .env keys stay as they are.
export NODE_ENV=production INLINE_WORKER=false APP_WEB_URL=$URL API_PUBLIC_URL=$URL CORS_ORIGIN=$URL \
       GOOGLE_OAUTH_REDIRECT_URL=$URL/v1/auth/google/callback AUTH_COOKIE_SECURE=true
for n in api worker web; do [ -f "$LOG/$n.pid" ] && kill "$(cat "$LOG/$n.pid")" 2>/dev/null || true; done
(cd apps/api && pnpm exec tsx src/db/migrate.ts >"$LOG/migrate.log" 2>&1) || fail "migrations failed, see $LOG/migrate.log"
(cd apps/api && nohup pnpm exec tsx src/index.ts >"$LOG/api.log" 2>&1 & echo $! >"$LOG/api.pid")
(cd apps/api && nohup pnpm exec tsx src/worker.ts >"$LOG/worker.log" 2>&1 & echo $! >"$LOG/worker.pid")
(cd apps/web && nohup pnpm exec vite preview --port 4173 --strictPort >"$LOG/web.log" 2>&1 & echo $! >"$LOG/web.pid")
for i in $(seq 60); do curl -sf http://127.0.0.1:8787/health >/dev/null && break; sleep 1; done
curl -sf http://127.0.0.1:8787/health >/dev/null || fail "API did not start, see $LOG/api.log"

echo "== 6/6 check"
grep "not configured" "$LOG/api.log" | sed 's/.*not configured/  not configured/' || true
for i in $(seq 30); do curl -sf "$URL/v1/health" >/dev/null && break; sleep 2; done
curl -sf "$URL/v1/health" >/dev/null && echo "  public link answers" || echo "  link not answering yet (tunnel can take ~30s); logs: $LOG"
cat <<MSG

  LIVE: $URL

  Google sign-in: add this to your OAuth client's Authorized redirect URIs (Google Cloud Console):
    $URL/v1/auth/google/callback
  The link changes on every start. Stop everything: bash scripts/termux-deploy.sh stop
MSG
