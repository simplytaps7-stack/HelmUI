# Run HelmUI + KDE Computer (one command)

Runs **HelmUI stack** (Postgres + API + Web) and the **standalone KDE Computer** container from `kde-computer/README.md` simultaneously.

> The two KDE runtimes are different containers:
> - `helmui-desktop-1` (optional compose profile) � HelmUI-integrated desktop config
> - `debian-kde` (standalone, per `kde-computer/README.md`) � independent KDE computer container

This one-command flow runs HelmUI + the standalone `debian-kde` container with **non-conflicting ports**.

## Prerequisites
- Docker Desktop / Docker Engine + Compose
- Ports free: `5173`, `8787`, `5432` (HelmUI), `3002`, `3003`, `8082` (standalone KDE)

## One command (PowerShell, from repo root)

```powershell
docker compose up -d --build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; docker build -f kde-computer/debian-kde.Dockerfile -t debian-kde ./kde-computer; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; docker rm -f debian-kde 2>$null; docker run -d --name debian-kde -p 3000:3000 -p 3001:3001 -p 8080:8080 -e PUID=1000 -e PGID=1000 -e TZ=UTC -e KDE_CONTROL_TOKEN=change-me -v debian-kde-config:/config --shm-size=4gb debian-kde
```

## What it does
1. `docker compose up -d --build` � builds/starts HelmUI: `postgres`, `api`, `web`
2. `docker build ... debian-kde` � builds standalone KDE image from `kde-computer/debian-kde.Dockerfile`
3. `docker rm -f debian-kde` � replaces any existing standalone container
4. `docker run ... debian-kde` � starts standalone KDE computer with its own name/ports/volume

## URLs
| Service | URL |
|---|---|
| HelmUI Web | http://localhost:5173 |
| HelmUI API health | http://localhost:8787/v1/health |
| HelmUI API ready | http://localhost:8787/v1/ready |
| KDE Computer (standalone) | http://localhost:3002 |
| KDE Computer HTTPS | https://localhost:3003 |
| KDE Control API | http://localhost:8082/health |

## Verify
```powershell
docker compose ps
docker ps --filter name=debian-kde
Invoke-RestMethod http://localhost:8787/v1/health
Invoke-RestMethod http://localhost:8787/v1/ready
Invoke-RestMethod http://localhost:8082/health
```

## Logs
```powershell
docker compose logs -f api web postgres
docker logs -f debian-kde
```

## Stop
```powershell
docker compose down
docker stop debian-kde; docker rm debian-kde
```

## Full reset (destructive: removes volumes)
```powershell
docker compose down -v
docker rm -f debian-kde; docker volume rm debian-kde-config
docker builder prune -a 
```

## Compose profile (preferred for HelmUI + desktop)

```powershell
docker rm -f debian-kde 2>$null; docker compose --profile desktop up -d --build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; docker compose --profile desktop ps
```

## Run ALL services at once (HelmUI + Desktop + PaddleOCR-VL, inside HelmUI)

```powershell
docker compose --profile desktop --profile ocr up -d --build
```

Starts: `postgres`, `api`, `web`, `browser-worker`, `desktop`, `paddleocr-vl` (all in the same HelmUI compose project/network).

Verify:
```powershell
docker compose --profile desktop --profile ocr ps
Invoke-RestMethod http://localhost:8787/v1/health
Invoke-RestMethod http://localhost:8866/health
```

## Fresh rerun (infra + local dev)

```powershell
# 1) Kill local HelmUI node processes (API/web dev)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'HelmUI\\apps\\(api|web)' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

# 2) Clean Docker for this project (containers + volumes)
docker compose --profile desktop down -v --remove-orphans

# 3) Start fresh infra
docker compose up -d postgres browser-worker
docker compose --profile desktop up -d --build desktop   # optional
pnpm --filter @helm/api build; pnpm --filter @helm/web build

# 4) Run HelmUI (API dev auto-runs DB migrations)
pnpm dev
```




docker compose down -v
docker compose up -d postgres
cd apps/api; pnpm db:migrate


docker exec -i $(docker compose ps -q postgres) psql -U helm -d helm -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
cd apps/api; pnpm db:migrate


# API + web (rebuild images)
docker compose up -d --build api web

# Full stack incl. postgres + browser-worker
docker compose up -d --build

# Desktop too (separate profile)
docker compose --profile desktop up -d --build desktop


# 1. Kill all HelmUI node processes
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'HelmUI' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; "killed $($_.ProcessId)" }

# 2. Wait for ports to free
Start-Sleep -Seconds 2

# 3. Restart one clean dev instance
pnpm dev



pnpm --filter @helm/api db:migrate
pnpm --filter @helm/api dev

# HelmUI + desktop + PaddleOCR-VL (all in one HelmUI compose project)
docker compose --profile desktop --profile ocr up -d --build

# host dev API mode (infra in Docker, API/web local hot reload)
docker compose --profile desktop --profile ocr up -d postgres browser-worker desktop paddleocr-vl
$env:DATABASE_URL="postgres://helm:helm@localhost:5432/helm"
pnpm install --frozen-lockfile
pnpm --filter @helm/api exec drizzle-kit migrate --config drizzle.config.ts
pnpm dev
# .env for host-run API: BROWSER_WORKER_URL=http://localhost:8790, KDE_CONTROL_URL=http://localhost:8080, PADDLEOCR_VL_URL=http://localhost:8866, OCR_ARTIFACT_BASE_URL=http://host.docker.internal:8787


Step 1 
## remove everything from docker  
docker ps -aq | ForEach-Object { docker rm -f $_ }; docker system prune -a --volumes -f

Step 2 
#Reset your build cache clear
docker compose down -v --remove-orphans

step 3 
#Run postgres
docker compose up -d postgres browser-worker

Step 4 
#Build Profile 
docker compose --profile desktop up -d --build desktop
docker compose --profile desktop --profile ocr up -d --build

pnpm --filter @helm/api build
pnpm --filter @helm/web build

pnpm --filter @helm/api build; pnpm --filter @helm/web build



Step 5 
Database-Migrate
$env:DATABASE_URL="postgres://helm:helm@localhost:5432/helm"
pnpm --filter @helm/api exec drizzle-kit migrate --config drizzle.config.ts

step 6 pnpm install
# or, to match lockfile exactly: 5.5 step 
pnpm install --frozen-lockfile

Step 7 
#Run in DEV mode for development 
pnpm dev
pnpm install
# or, to match lockfile exactly: 5.5 step 
pnpm install --frozen-lockfile


docker compose --profile desktop --profile ocr ps
Invoke-RestMethod http://localhost:8787/v1/health
Invoke-RestMethod http://localhost:8866/health


## Run on an Android phone (Termux) with a public link
1. Install Termux (F-Droid build), then: `pkg install git gh && gh auth login`
2. `gh repo clone simplytaps7-stack/HelmUI && cd HelmUI && git checkout Domain-Plan-04-Real-Estate-AI-Operations-Workspace`
3. Copy your `apps/api/.env` from the PC into `HelmUI/apps/api/.env` (never commit it).
4. `bash scripts/termux-deploy.sh` → prints `LIVE: https://….trycloudflare.com`. Stop: `bash scripts/termux-deploy.sh stop`.
5. Add `<LIVE link>/v1/auth/google/callback` to the Google OAuth client's redirect URIs (the link changes each start).
Runs in production mode: dev login is off, login is Google only. Live voice calls (LiveKit agent) are not started on the phone.

## Volunteer Agent website
- `/` landing, `/#/login`, `/#/signup`, `/#/app` dashboard. Outside production the login page offers a demo coordinator and a demo volunteer.
- Set `VOL_ADMIN_KEY` in `apps/api/.env`, then open `/?verify` to verify organisations. Only a verified organisation can publish projects or use the desktop.
