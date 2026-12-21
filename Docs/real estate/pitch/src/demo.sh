#!/bin/bash
# Demo stack: live .env (real LLM) + Telegram pointed at the simulated Bot API on :8798 (webhook mode, nothing reaches Telegram).
SP=/tmp/claude-0/s/536772759777/scratchpad
pkill -f "tsx src/index.ts"; pkill -f "tsx src/worker.ts"; pkill -f tg_mock.py; sleep 2
pg_lsclusters | grep -q online || pg_ctlcluster 16 main start
nohup python3 $SP/tg_mock.py > $SP/tg_mock.log 2>&1 &
cd /home/user/HelmUI/apps/api; export NODE_USE_ENV_PROXY=1 TELEGRAM_BOT_TOKEN=123456:demo-token TELEGRAM_BOT_USERNAME=HelmDemoBot TELEGRAM_WEBHOOK_SECRET=demo-secret TELEGRAM_API_BASE=http://127.0.0.1:8798
INLINE_WORKER=false nohup pnpm exec tsx src/index.ts > $SP/api.log 2>&1 &
nohup pnpm exec tsx src/worker.ts > $SP/worker.log 2>&1 &
cd ../web; pgrep -f "vite --port 5173" >/dev/null || nohup pnpm exec vite --port 5173 > $SP/web.log 2>&1 &
for i in $(seq 40); do curl -sf localhost:8787/health >/dev/null && echo up && exit 0; sleep 1; done; echo down; tail -5 $SP/api.log
