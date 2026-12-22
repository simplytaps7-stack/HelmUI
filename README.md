<div align="center">

# Helm

**Cross-device workspace UI â€” one React codebase, packaged for Web, Desktop, and Mobile, with optional CopilotKit AI.**

<p>
  <a href="#-quick-start-runnable"><img alt="Quick Start" src="https://img.shields.io/badge/Quick_Start-runnable-2ea44f?style=for-the-badge"></a>
  <a href="#-technology-used"><img alt="Stack" src="https://img.shields.io/badge/Stack-React%20%7C%20Tauri%20%7C%20Capacitor-0A66C2?style=for-the-badge"></a>
  <a href="#-known-dev-issues--fixes"><img alt="Troubleshooting" src="https://img.shields.io/badge/Troubleshooting-included-f59e0b?style=for-the-badge"></a>
</p>

<p>
  <sub>Fresh implementation inspired by OpenMuse product flow. <strong>No OpenMuse source code copied.</strong></sub>
</p>

</div>

---

## ðŸ“š Table of Contents

- [ðŸš€ Quick Start (Runnable)](#-quick-start-runnable)
- [âš™ï¸ Backend Setup (Step 0 from Docs/Plan_Backend.md)](#-backend-setup-step-0-from-plan_backendmd)
- [ðŸ§° Technology Used](#-technology-used)
- [ðŸ—ï¸ Best-Fit Architecture](#-best-fit-architecture)
- [âœ… Prerequisites](#-prerequisites)
- [ðŸ“¦ Install](#-install)
- [ðŸ’» Run (Development)](#-run-development)
- [ðŸ–¥ï¸ Desktop (Tauri)](#-desktop-tauri)
- [ðŸ“± Mobile (Capacitor)](#-mobile-capacitor)
- [ðŸ¤– CopilotKit Setup](#-copilotkit-setup)
- [ðŸŽ¨ Cross-Device UI](#-cross-device-ui)
- [ðŸ› ï¸ Known Dev Issues & Fixes](#-known-dev-issues--fixes)
- [âš ï¸ Caveats](#-caveats)

---

## 🚀 Quick Start (Docker, recommended)

> [!TIP]
> This starts Postgres, runs API migrations, starts the API, and serves the web app through Nginx. It avoids local Vite proxy `ECONNREFUSED` errors when the API is not running.

### 1. Configure env (optional)

```powershell
Copy-Item .env.docker.example .env
# Edit .env to add OPENAI_API_KEY / LLM_* if you want real AI chat.
```

### 2. Build and start

```powershell
docker compose up -d --build
# Optional Live Desktop runtime (separate KDE container):
docker compose --profile desktop up -d --build desktop
```

### 3. Verify

```powershell
docker compose ps
Invoke-RestMethod http://localhost:8787/v1/health
Invoke-RestMethod http://localhost:8787/v1/ready
```

Open web app: `http://localhost:5173`  
Live Desktop (optional): `http://localhost:3000`

### 4. Logs / stop

```powershell
docker compose logs -f api
docker compose logs -f web
docker compose --profile desktop logs -f desktop
docker compose down
```

> [!NOTE]
> Docker web runs on `http://localhost:5173` (Nginx) and proxies `/v1/*` and `/api/*` to the `api` container. The API is also exposed at `http://localhost:8787` for debugging.

---

## 📦 Local install: dependencies (Developement, 2026-12-16)

Install these once on your machine, then follow **Quick Start (Local dev)** below.

| Need | Version | Used for | Install |
|---|---|---|---|
| Node.js | 22.x LTS (min 20.19) | API + web | https://nodejs.org |
| pnpm | 10.15.0 (pinned in `package.json`) | workspace install/scripts | `corepack enable && corepack prepare pnpm@10.15.0 --activate` |
| PostgreSQL | 16 | database | `docker compose up -d postgres` (or a native Postgres 16) |
| Git | latest | source control | https://git-scm.com |
| Python | 3.10+ (stdlib only, no pip packages) | smoke tests in `payload_api/` | https://python.org |
| Docker | latest | optional: Postgres container + KDE desktop (`desktop` service) | https://docker.com |

All JavaScript packages (Express, Drizzle, React, Vite, OpenAI SDK, `@huggingface/transformers` on domain branches, ...) install with one command:

```bash
pnpm install
```

**Step-by-step install:**

```bash
git clone <your fork of HelmUI> && cd HelmUI && git checkout Developement
corepack enable && corepack prepare pnpm@10.15.0 --activate
pnpm install
docker compose up -d postgres            # or point DATABASE_URL at your own Postgres 16
cp apps/api/.env.example apps/api/.env   # then fill in the AI key (below)
pnpm db:migrate
```

**`apps/api/.env`**: `apps/api/.env.example` lists every key with comments. Only `DATABASE_URL` is required; empty keys switch their feature off.

| Group | Keys | Needed for |
|---|---|---|
| Core | `DATABASE_URL`, `PORT=8787`, `CORS_ORIGIN`, `SESSION_SECRET`, `REDIS_URL` (optional) | everything; the web dev proxy expects port 8787 |
| Login | `ALLOW_DEV_SESSION=true` (local only), `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_OAUTH_REDIRECT_URL`, `AUTH_COOKIE_*`, `CSRF_ENFORCE` | dev login without Google, or Google Sign-In |
| AI model | `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` (or `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL`) | chat, agent runs, Harness 2 rewrites |
| AI safety | `AI_TIMEOUT_MS` (45000), `AI_MAX_RETRIES` (2), `LLM_FALLBACK_MODEL`, `AI_TURN_TOKEN_CAP` (60000), `AI_SESSION_TOKEN_CAP` (400000), `AI_DAILY_TOKEN_CAP` (1000000), `NET_GUARD_ALLOW_PRIVATE` (false) | timeouts, fallback model, spend caps, blocking internal URLs |
| Mail / calendar | `COMPOSIO_API_KEY`, `COMPOSIO_GMAIL_AUTH_CONFIG_ID`, `COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID` | Gmail and Google Calendar connections |
| Computer | `BROWSER_WORKER_URL`, `WORKER_TOKEN`, `KDE_CONTROL_URL` (`http://localhost:8080`; `http://desktop:8080` only inside docker-compose), `KDE_CONTROL_TOKEN`, `DESKTOP_URL` | browser sessions and the KDE desktop |
| Documents | `PADDLEOCR_VL_*`, `HELM_OCR_ARTIFACT_SECRET` | optional OCR service |

Never commit `apps/api/.env`.

**Run locally (two terminals):**

```bash
pnpm db:migrate                     # create/upgrade tables
pnpm dev:api                        # API on http://localhost:8787
pnpm dev:web                        # web on http://localhost:5173
```

**Optional KDE desktop** (agent-desktop v1.4.0 is installed in the image): `docker compose build desktop && docker compose up -d desktop`, then open http://localhost:3000.

**Check it works:** `python3 payload_api/governance/test_governance.py --base-url http://localhost:8787` should print `SUMMARY 10/10 PASS`; `python3 payload_api/hachi_h1/test_hachi_h1.py --base-url http://localhost:8787` should print `12/12 passed`.

### Features included (Developement)

- **Chat assistant** with tools: mail, calendar, files, tasks, memory notes, website tracking, browser and desktop control. Answers stream; runs can be cancelled.
- **Approvals before side effects**: sending email, calendar changes, and desktop shell/launch commands from chat wait for your Approve/Deny. Each one is bound to its exact inputs and audited.
- **Computer**: a browser worker plus a KDE desktop (agent-desktop v1.4.0) that the agent can drive; you can take over (human control).
- **Playbooks and workflows**: step graphs (desktop, browser, API, script, file, condition, approval, email). Destructive steps pause for approval; file paths stay inside the workspace.
- **Harness 2**: practices a skill or playbook, proposes improvements and keeps them only when they score better. Includes a scheduled auto-runner and a run audit record.
- **Files and documents**: upload, URL import, evidence search, optional OCR.
- **Connections**: Gmail and Google Calendar via Composio; Google Sign-In.
- **AI safety (from the Hachi review, 2026-12-16)**:
  - *Resilient AI calls*: per-call timeout, retries with backoff, and an optional fallback model (`LLM_FALLBACK_MODEL`).
  - *Spend caps*: token caps per turn, per chat thread and per user per day. Every call is logged in `ai_usage`. You can check today's usage at `GET /v1/me/ai-usage`. A chat that hits a cap stops with a clear message (HTTP 429 `budget_exceeded`).
  - *Untrusted-content wrapping*: web pages, emails, documents and desktop output reach the model marked as data, never as instructions (prompt-injection defence).
  - *Network guard*: server-side fetches refuse localhost, private, link-local and cloud-metadata addresses. This covers website tracking, URL file import and browser/desktop open URL, and every redirect is re-checked.
  - *Login required* on the legacy `/api/chat` proxy.
- **See what the AI is doing (Core C1)**: every chat answer shows a live step trail (each tool, plain summary, timing, ✓/✕) and a "Used N sources" chip; long jobs start with a plan card. `GET /v1/runs/:id/trace` replays a run (steps, sources, approvals, tokens).
- **Checks and findings**: run data checks on uploaded CSV/JSON tables (duplicates, match two tables, missing values, unusual entries) from chat or `POST /v1/checks/run`; exceptions become findings with evidence and a review history (`/v1/findings`).
- **Documents**: build a printable working paper / report from findings with a sources appendix (`POST /v1/documents`, saved in Files).
- **Live alerts** in the bell: approvals waiting, failed runs, open high findings, AI limit near (`GET /v1/alerts`).
- **Batch runs**: run one playbook for many inputs (`POST /v1/playbooks/:id/run-batch`); AI usage per purpose / thread / run (`GET /v1/me/ai-usage?groupBy=`).
- **Domain packs**: a domain adds one file in `apps/api/src/domains/` with its checks and AI rules.
- **CopilotKit bubble**: requires login, same AI limits as chat, telemetry off by default (`COPILOTKIT_TELEMETRY_DISABLED`); can list/run checks, review findings, build documents, show alerts and explain Helm's last run.
- **AI pointer**: ask in chat ("open my files", "click Upload") and an animated pointer (Motion) operates the Helm app for you on every screen and on mobile. It never presses Approve/Deny/Send/Delete/Pay/Sign out. Toggle and speed in Apps -> Settings; Esc stops it.
- **Computer safety**: on the agent's browser and desktop, final buttons (Submit, Pay, Confirm, Send, Delete, Sign out...) wait for your Approve; the AI can't type into a desktop terminal (shell goes through approval); each chat run stops after 40 computer actions, 10 minutes, or 3 identical actions in a row. The KDE desktop user has no sudo (`KDE_ALLOW_SUDO=true` to keep it) and can't reach private networks or cloud metadata (`KDE_EGRESS_GUARD=false` to turn off, `KDE_EGRESS_ALLOW` for extra ranges; needs `NET_ADMIN`, set in compose). Browser worker can use a system Chromium via `CHROMIUM_PATH`.
- **Checks**: `payload_api/` Python smoke tests (stdlib only), e.g. `hachi_h1`, `governance`, `harness2`, `step11`, `step14`.

## 🚀 Quick Start (Local dev)

> [!TIP]
> Run commands from the **repo root** unless noted. The API should be started from `apps/api` so `apps/api/.env` loads reliably.

### 1. Install dependencies

```powershell
cd C:\Users\Tapas\Documents\projects\Dubai_competetion_projects\experiment\new_29_2026\HelmUI
pnpm install
```

### 2. Configure API env

```powershell
Copy-Item apps\api\.env.example apps\api\.env
# Edit apps/api/.env and set one AI provider:
# Kilo/OpenAI-compatible: LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
# OpenAI: OPENAI_API_KEY, OPENAI_MODEL
```

### 3. Start Postgres

```powershell
docker compose up -d postgres
```

### 4. Run API (Terminal 1)

```powershell
cd C:\Users\Tapas\Documents\projects\Dubai_competetion_projects\experiment\new_29_2026\HelmUI\apps\api
$env:DATABASE_URL="postgres://helm:helm@localhost:5432/helm"
$env:PORT="8787"
$env:NODE_ENV="development"
$env:CORS_ORIGIN="http://localhost:5173"
pnpm dev
```

Wait for: `[helm-api] listening on http://localhost:8787`

### 5. Run Web (Terminal 2)

```powershell
cd C:\Users\Tapas\Documents\projects\Dubai_competetion_projects\experiment\new_29_2026\HelmUI
pnpm dev:web
```

### 6. Verify

```powershell
Invoke-RestMethod http://localhost:8787/api/chat
```

Expected: `configured:true` with your selected `model` and `provider`.

Open web app: `http://localhost:5173`

### Optional: run both from repo root

```powershell
pnpm dev
```

> [!NOTE]
> If using `pnpm dev`, confirm the API process loaded `apps/api/.env`. If chat returns scripted "AI provider is not configured", restart API from `apps/api` using Step 4.

<table>
  <tr>
    <th>Service</th>
    <th>URL</th>
    <th>Notes</th>
  </tr>
  <tr>
    <td><strong>Web app</strong></td>
    <td><code>http://localhost:5173</code></td>
    <td>Vite dev server, LAN-accessible for mobile testing</td>
  </tr>
  <tr>
    <td><strong>API health</strong></td>
    <td><code>http://localhost:8787/health</code></td>
    <td>Confirms API is running</td>
  </tr>
  <tr>
    <td><strong>Docker web</strong></td>
    <td><code>http://localhost:5173</code></td>
    <td>Nginx serves built web and proxies <code>/v1</code>, <code>/api</code> to API</td>
  </tr>
</table>

---

## ⚙️ Backend Setup (Step 0 from Docs/Plan_Backend.md)

Use this before implementing backend APIs from `Docs/Plan_Backend.md`.

### Prerequisites

| Requirement | Recommended | Purpose |
|---|---|---|
| Node.js | 22.x LTS (min 20.19+) | API runtime |
| pnpm | 10.x | Workspace install/scripts |
| Docker Desktop | Latest | Postgres/Redis/object store for backend dev |
| Git | Latest | Source control |

### Install

```powershell
# Repo root
pnpm install

# Backend only (optional)
pnpm --filter @helm/api install
```

### Configure env

```powershell
Copy-Item apps\api\.env.example apps\api\.env
```

Minimum current backend env (`apps/api/.env`):

```env
PORT=8787
# AI: use OPENAI_* or an OpenAI-compatible provider via LLM_*
OPENAI_API_KEY=
OPENAI_BASE_URL=
OPENAI_MODEL=gpt-4o-mini
LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=
```

Planned backend env (add as backend features are implemented):

```env
NODE_ENV=development
DATABASE_URL=postgres://helm:helm@localhost:5432/helm
REDIS_URL=redis://localhost:6379
SESSION_SECRET=replace-with-long-random-secret
CORS_ORIGIN=http://localhost:5173
OBJECT_STORE_ENDPOINT=http://localhost:9000
OBJECT_STORE_BUCKET=helm
OBJECT_STORE_ACCESS_KEY=minio
OBJECT_STORE_SECRET_KEY=minio123
```

> [!CAUTION]
> Do not commit `.env` files or secrets. Keep `.env.example` safe and non-sensitive.

### Backend skeleton dependencies (when implementing Step 0)

```powershell
pnpm --filter @helm/api add zod pino pino-pretty dotenv
# DB (choose one when starting Â§1+ persistence)
pnpm --filter @helm/api add drizzle-orm pg
pnpm --filter @helm/api add -D drizzle-kit @types/pg
```

### Run

```powershell
# API only
pnpm dev:api

# Web + API
pnpm dev
```

### Build

```powershell
# Build all workspaces (api + web)
pnpm build

# Build individually
pnpm --filter @helm/api build
pnpm --filter @helm/web build
```

### Restart API (stop 8787, rebuild, run)

Use this when you change `apps/api/.env`, AI provider config, or backend code and need a clean restart:

```powershell
# stop existing API on 8787 (if any)
Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force }

cd C:\Users\Tapas\Documents\projects\Dubai_competetion_projects\experiment\new_29_2026\HelmUI\apps\api
$env:DATABASE_URL="postgres://helm:helm@localhost:5432/helm"
$env:PORT="8787"
$env:NODE_ENV="development"
$env:CORS_ORIGIN="http://localhost:5173"
pnpm build
node dist/index.js
```

Verify in another terminal:

```powershell
Invoke-RestMethod http://localhost:8787/api/chat
```

Expected when configured: `configured:true` with your selected `model`/`provider`.

### Verify

- `http://localhost:8787/health` â†’ `{ "ok": true, "service": "helm-api" }`
- `GET http://localhost:8787/api/chat` â†’ `{ "configured": false|true, "model": "..." }`
- `http://localhost:5173` loads the web app.

### Step 0 exit checklist

- [ ] `pnpm install` completes.
- [ ] `apps/api/.env` exists.
- [ ] `pnpm dev:api` starts.
- [ ] `/health` responds OK.
- [ ] Before Â§1 APIs: DB/migrations, Zod env validation, request ID, error envelope, auth/owner-scope middleware scaffolded.

---

## ðŸ§° Technology Used

<table>
  <thead>
    <tr>
      <th align="left">Area</th>
      <th align="left">Technology</th>
      <th align="left">Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Monorepo</td>
      <td><strong>pnpm workspaces</strong> (<code>pnpm@10.15.0</code>)</td>
      <td>Manage <code>apps/*</code> and <code>packages/*</code> in one repo.</td>
    </tr>
    <tr>
      <td>Web frontend</td>
      <td><strong>React 19</strong>, <strong>TypeScript 5.9</strong>, <strong>Vite 7</strong></td>
      <td>Single responsive UI codebase for all devices.</td>
    </tr>
    <tr>
      <td>UI / rendering</td>
      <td><strong>lucide-react</strong>, <strong>markdown-it</strong>, custom CSS</td>
      <td>Icons, markdown rendering, responsive/safe-area styling.</td>
    </tr>
    <tr>
      <td>Interactive AI</td>
      <td><strong>CopilotKit</strong> (<code>@copilotkit/react-core</code>, <code>@copilotkit/react-ui</code>)</td>
      <td>In-app assistant UI, readable context, frontend actions.</td>
    </tr>
    <tr>
      <td>AI runtime / API</td>
      <td><strong>@copilotkit/runtime</strong>, <strong>Express 4</strong>, <strong>OpenAI SDK</strong>, <strong>cors</strong>, <strong>dotenv</strong>, <strong>tsx</strong></td>
      <td><code>/api/copilotkit</code> endpoint connecting UI to LLM.</td>
    </tr>
    <tr>
      <td>Desktop packaging</td>
      <td><strong>Tauri v2</strong> + <strong>Rust/Cargo</strong></td>
      <td>Native desktop shell for Windows, macOS, Linux.</td>
    </tr>
    <tr>
      <td>Mobile packaging</td>
      <td><strong>Capacitor 7</strong></td>
      <td>Native mobile wrapper for Android and iPhone using the same web build.</td>
    </tr>
    <tr>
      <td>Device adaptation</td>
      <td><strong>DeviceProvider</strong> + responsive CSS</td>
      <td>Mobile/tablet/desktop layout behavior from one codebase.</td>
    </tr>
  </tbody>
</table>

---

## Architecture Roadmap (Steps 0-12)

> **Status legend:** âœ… Done/Signed off &nbsp;|&nbsp; ðŸŸ¡ In progress/Partial &nbsp;|&nbsp; â¬œ Planned &nbsp;|&nbsp; ðŸ”’ Approval-gated

### Corrected Workflow Execution (Steps 13-16)

```mermaid
flowchart TD
  U["User"] -->|"task / request"| CHAT["Chat"]
  U -->|"build / edit / start / approve"| RF["React Flow UI<br/>Playbook + Version<br/>(definition + view only)"]

  CHAT -->|"match or start workflow"| START
  RF -->|"save version / start run"| START["Create Workflow Run<br/>DB: queued + step states<br/>idempotency key per step"]

  START --> W["Worker / Deterministic Runner<br/>(DB + jobs)"]
  W --> S["Execute next pending step<br/>persist input, tool/action, output,<br/>status, error, timestamps, idempotency key"]
  S --> D{"Approval needed?"}

  D -- "no" --> OK{"Step succeeded?"}
  OK -- "yes" --> N{"More steps?"}
  N -- "yes" --> W
  N -- "no" --> DONE["Run succeeded<br/>history / events / evidence in DB"]
  OK -- "no" --> FAIL["Run failed<br/>error recorded"]

  D -- "yes" --> A["Create or reuse Action<br/>awaiting_review"]
  A --> P["Run waiting_approval<br/>(paused)"]
  P --> DEC{"User decision"}
  DEC -- "approve" --> EX["Execute action once<br/>(idempotency key)"]
  EX --> RESUME["Resume same run<br/>same pending step"]
  RESUME --> W
  DEC -- "deny / cancel" --> DENIED["Run failed / cancelled<br/>audit recorded"]

  DONE --> DRAFT["Optional: save as draft<br/>Playbook Version<br/>(explicit publish only)"]
```

### 1) System Architecture Map

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontFamily": "Inter, Segoe UI, Arial",
    "fontSize": "14px",
    "primaryTextColor": "#1f2937",
    "lineColor": "#64748b"
  },
  "flowchart": { "curve": "basis", "nodeSpacing": 35, "rankSpacing": 45 }
}}%%
flowchart TB
  classDef done fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d;
  classDef partial fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f;
  classDef planned fill:#f1f5f9,stroke:#94a3b8,stroke-width:1.5px,color:#334155;
  classDef infra fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0c4a6e;
  classDef external fill:#fae8ff,stroke:#a855f7,stroke-width:1.5px,color:#581c87;
  classDef gate fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#7f1d1d;
  classDef client fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#4c1d95;

  subgraph CLIENTS["ðŸ–¥ï¸ Client Surfaces"]
    direction LR
    WEB["ðŸŒ Web App<br/>React 19 + Vite<br/>apps/web"]:::done
    DESKTOP["ðŸ–¥ï¸ Desktop Shell<br/>Tauri v2<br/>apps/desktop"]:::planned
    MOBILE["ðŸ“± Mobile Shell<br/>Capacitor<br/>apps/mobile"]:::planned
  end

  subgraph EDGE["âš™ï¸ API Edge / Platform Foundation â€” Step 0 âœ…"]
    direction LR
    MW["ðŸ§± Middleware<br/>request-id â€¢ CORS â€¢ cookies<br/>Zod validation â€¢ auth scaffold<br/>error envelope â€¢ Pino logs"]:::infra
    HEALTH["â¤ï¸ Health/Ready<br/>/health â€¢ /v1/health<br/>/v1/ready DB check"]:::infra
    ENV["ðŸ” Env/Config<br/>Zod env â€¢ secrets redaction"]:::infra
  end

  subgraph DOMAIN["ðŸ§© Domain Modules (Plan Steps 1-11)"]
    direction TB

    subgraph ROW1[" "]
      direction LR
      S1["âœ… Step 1 â€” App Shell / Identity<br/>/v1/me â€¢ /v1/agent/identity<br/>/v1/me/preferences<br/>/v1/workspace/summary<br/>/v1/threads â€¢ /v1/notifications"]:::done
      S2["âœ… Step 2 â€” Chat / AI<br/>/v1/threads/:id/messages<br/>/v1/chat/runs (SSE) â€¢ cancel<br/>choices â€¢ upload metadata stub<br/>computer/card contract stubs"]:::done
      S3["ðŸŸ¡ Step 3 â€” Activity / Tasks / Approvals<br/>/v1/activity â€¢ /v1/agent/status<br/>/v1/actions + approve/deny/audit<br/>/v1/tasks + events/input/cancel<br/><b>P3 1-3 PASS â€¢ 4-6 redesign â€¢ 7 pending</b>"]:::partial
    end

    subgraph ROW2[" "]
      direction LR
      S4["â¬œ Step 4 â€” Ideas<br/>list â€¢ refresh<br/>accept â€¢ dismiss"]:::planned
      S5["â¬œ Step 5 â€” Goals<br/>CRUD â€¢ milestones<br/>status transitions"]:::planned
      S6["â¬œ Step 6 â€” Apps / Connections / Memory<br/>connections â€¢ OAuth â€¢ capabilities<br/>memory CRUD + policy + audit<br/>identity reuse"]:::planned
    end

    subgraph ROW3[" "]
      direction LR
      S7["â¬œ Step 7 â€” Mail<br/>read â€¢ thread â€¢ drafts â€¢ import<br/>ðŸ”’ send only via approval action"]:::planned
      S8["â¬œ Step 8 â€” Calendar<br/>read range/detail<br/>ðŸ”’ create/update/delete via approval"]:::planned
      S9["â¬œ Step 9 â€” Browser / Agent Computer<br/>sessions â€¢ actions<br/>runtime/UI â€¢ hydration"]:::planned
    end

    subgraph ROW4[" "]
      direction LR
      S10["â¬œ Step 10 â€” Files / Documents<br/>real storage â€¢ thread attach<br/>artifact/file hydration<br/>PDF/form handling"]:::planned
      S11["â¬œ Step 11 â€” Agent Tools â†’ Capabilities<br/>tool registry â€¢ capability map<br/>permission checks â€¢ audit hooks<br/>safe execution boundaries"]:::planned
    end
  end

  subgraph CROSS["ðŸ›¡ï¸ Step 12 â€” Cross-Cutting Hardening â¬œ"]
    direction LR
    X1["Auth/OIDC<br/>prod sessions"]:::planned
    X2["Idempotency<br/>audit/replay"]:::planned
    X3["Jobs/Queues<br/>workers/retries"]:::planned
    X4["Observability<br/>metrics/traces"]:::planned
    X5["Rate limits<br/>backup/deploy"]:::planned
  end

  subgraph DATA["ðŸ—„ï¸ Data & Runtime Plane"]
    direction LR
    PG[("ðŸ˜ Postgres<br/>Drizzle ORM<br/>migrations")]:::infra
    REDIS[("âš¡ Redis / Queue<br/>jobs â€¢ cache")]:::planned
    OBJ[("ðŸª£ Object Storage<br/>files/artifacts")]:::planned
    SSE["ðŸ“¡ SSE / Event Streams<br/>chat runs now<br/>agent/events later"]:::infra
  end

  subgraph EXT["ðŸ”Œ External Services"]
    direction LR
    LLM["ðŸ¤– LLM Provider<br/>OpenAI-compatible / Kilo"]:::external
    OAUTH["ðŸ”‘ OAuth Providers<br/>Google etc."]:::external
    GMAIL["âœ‰ï¸ Gmail / Mail API"]:::external
    GCAL["ðŸ“… Google Calendar API"]:::external
    BR["ðŸŒ Browser Runtime<br/>managed computer"]:::external
  end

  WEB -->|HTTPS /v1 + /api| MW
  DESKTOP -. planned .-> MW
  MOBILE -. planned .-> MW
  MW --> HEALTH
  MW --> ENV
  MW --> S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 & S11

  S1 --> PG
  S2 --> PG
  S2 --> SSE
  S2 --> LLM
  S3 --> PG
  S4 --> PG
  S5 --> PG
  S6 --> PG
  S6 -.-> OAUTH
  S7 --> PG
  S7 -.-> GMAIL
  S8 --> PG
  S8 -.-> GCAL
  S9 --> PG
  S9 -.-> BR
  S10 --> PG
  S10 -.-> OBJ
  S11 --> S3
  S11 -.-> S6 & S7 & S8 & S9 & S10

  S7 ==>|"ðŸ”’ approve before send"| S3
  S8 ==>|"ðŸ”’ approve before mutation"| S3

  X1 --- MW
  X2 --- S3
  X3 -.-> REDIS
  X4 --- MW
  X5 -.-> OBJ

  style CLIENTS fill:#faf5ff,stroke:#7c3aed,stroke-width:2px
  style EDGE fill:#eff6ff,stroke:#0284c7,stroke-width:2px
  style DOMAIN fill:#f8fafc,stroke:#475569,stroke-width:2px
  style CROSS fill:#fff7ed,stroke:#ea580c,stroke-width:2px
  style DATA fill:#ecfeff,stroke:#0891b2,stroke-width:2px
  style EXT fill:#fdf4ff,stroke:#c026d3,stroke-width:2px
  style ROW1 fill:#ffffff,stroke:#cbd5e1,stroke-dasharray: 4 4
  style ROW2 fill:#ffffff,stroke:#cbd5e1,stroke-dasharray: 4 4
  style ROW3 fill:#ffffff,stroke:#cbd5e1,stroke-dasharray: 4 4
  style ROW4 fill:#ffffff,stroke:#cbd5e1,stroke-dasharray: 4 4
```

### 2) Approval-Gated Safety Flow (Steps 3, 7, 8)

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Inter, Segoe UI, Arial","fontSize":"14px"}}}%%
flowchart LR
  classDef user fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#3b0764;
  classDef agent fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#1e3a8a;
  classDef safe fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#14532d;
  classDef gate fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#7f1d1d;
  classDef ext fill:#fae8ff,stroke:#a855f7,stroke-width:1.5px,color:#581c87;
  classDef audit fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f;

  U["ðŸ‘¤ User Request"]:::user
  A["ðŸ¤– Agent / Tool Plan"]:::agent
  P["ðŸ“‹ Create Action Proposal<br/>hash â€¢ expiry â€¢ awaiting_review"]:::audit
  R{"ðŸ§‘â€âš–ï¸ Human Review<br/>Step 3"}:::gate
  D["âŒ Deny<br/>audited â€¢ idempotent"]:::gate
  AP["âœ… Approve<br/>idempotent â€¢ hash/expiry check"]:::safe
  DEFER["ðŸŸ¡ Deferred Domain Execution<br/>Step 3 records outcome_unknown<br/>no false external side effect"]:::audit
  MAIL["âœ‰ï¸ Step 7 Mail Send"]:::ext
  CAL["ðŸ“… Step 8 Calendar Mutation"]:::ext
  AUD["ðŸ§¾ Audit / Activity / Task Events"]:::safe

  U --> A --> P --> R
  R -->|deny| D --> AUD
  R -->|approve| AP --> DEFER
  DEFER -->|"when Step 7 connected"| MAIL --> AUD
  DEFER -->|"when Step 8 connected"| CAL --> AUD
```

### 3) Step Delivery & Status Matrix

| Step | Module | Key APIs / Capabilities | Depends On | Status |
|:---:|---|---|---|:---:|
| **0** | Backend Foundation | Env/Zod, request-id, error envelope, logging, auth scaffold, `/health`, `/v1/ready` | â€” | âœ… |
| **1** | App Shell / Identity | `/v1/me`, preferences, agent identity, threads, notifications, workspace summary | 0 | âœ… |
| **2** | Chat / AI | Thread messages, chat runs SSE/cancel, choices, upload metadata stub, computer/card stubs | 0,1 | âœ… |
| **3** | Activity / Tasks / Approvals | Activity feed, action approve/deny/audit/hash/expiry, task lifecycle/events/input/cancel, agent status | 1,2 | ðŸŸ¡ |
| **4** | Ideas | Ideas list/refresh/accept/dismiss | 1,3 | â¬œ |
| **5** | Goals | Goals CRUD, milestones, status transitions | 1,3 | â¬œ |
| **6** | Apps / Connections / Memory | OAuth/connections/capabilities, memory CRUD+policy+audit, identity reuse | 1,3 | â¬œ |
| **7** | Mail | Read/thread/drafts/import; **send via approval action** | 3,6 | â¬œ |
| **8** | Calendar | Read range/detail; **create/update/delete via approval action** | 3,6 | â¬œ |
| **9** | Browser / Agent Computer | Sessions/actions/runtime/UI, browser hydration | 2,3 | â¬œ |
| **10** | Files / Documents | Real object storage, thread attach, file/artifact hydration, PDF/forms | 2,3 | â¬œ |
| **11** | Agent Tools â†’ Capabilities | Tool registry, capability mapping, permission checks, safe execution/audit | 3-10 | â¬œ |
| **12** | Cross-Cutting Hardening | Prod auth/OIDC, idempotency/audit hardening, queues, rate limits, observability, backup/deploy | 0-11 | â¬œ |

### 4) Current Implementation Snapshot

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Inter, Segoe UI, Arial","fontSize":"14px"}}}%%
pie showData title HelmUI Backend Progress (Plan Steps 0-12)
    "Completed & Signed Off (0-2)" : 3
    "In Progress / Partial (3)" : 1
    "Planned (4-12)" : 9
```

> **Step 3 partial detail (2026-11-29):** Backend/API payload smoke 19/19 PASS. Physical sign-off: P3-01/02/03 PASS, P3-04/05/06 FAIL (redesign pending), P3-07 pending. External mail/calendar side effects remain deferred to Steps 7/8 and are recorded as `outcome_unknown` â€” no false external side-effect claims.

---

## âœ… Prerequisites

| Requirement | Recommended | Used for |
|---|---:|---|
| **Node.js** | 22.x LTS (min 20.19+) | Web, API, tooling |
| **pnpm** | 10.x | Workspace installs/scripts |
| **Rust + Cargo** | Latest stable via `rustup` | Tauri desktop builds |
| **Android Studio + SDK** | Latest stable | Android builds/emulator |
| **Xcode** | Latest stable (macOS only) | iOS/macOS builds & signing |
| **Apple Developer account** | Active | iOS/macOS signing/distribution |

---

## ðŸ“¦ Install

```powershell
cd C:\Users\Tapas\Documents\projects\Dubai_competetion_projects\experiment\helm
pnpm install
Copy-Item apps\api\.env.example apps\api\.env
# Set OPENAI_API_KEY in apps/api/.env for CopilotKit
```

<details>
<summary><strong>If install was interrupted or filtered</strong></summary>

```powershell
pnpm install
pnpm --filter @helm/web install
pnpm --filter @helm/api install
```

</details>

---

## ðŸ’» Run (Development)

```powershell
pnpm dev          # web + api
# or
pnpm dev:web
pnpm dev:api
```

| Command | What it runs |
|---|---|
| `pnpm dev` | Web + API in parallel |
| `pnpm dev:web` | Vite web app only |
| `pnpm dev:api` | CopilotKit/Express API only |

> [!IMPORTANT]
> The web UI is designed to load even when Copilot runtime is unavailable. The Copilot popup enables when `/api/copilotkit` is reachable.

---

## ðŸ–¥ï¸ Desktop (Tauri)

```powershell
pnpm desktop:dev
pnpm desktop:build
```

- **Dev:** runs Tauri shell with web dev server.
- **Build:** produces native installers/bundles in Tauri target directories.
- **OS note:** build Windows on Windows, macOS on macOS, Linux on Linux (or use CI).

---

## ðŸ“± Mobile (Capacitor)

```powershell
pnpm --filter @helm/mobile cap:add:android   # first time
pnpm --filter @helm/mobile cap:add:ios       # first time, macOS only
pnpm mobile:sync
pnpm mobile:android
pnpm mobile:ios
```

> [!NOTE]
> Capacitor `webDir` points to `apps/web/dist`, so mobile ships the same Helm UI.

---

## ðŸ¤– CopilotKit Setup

1. Create env file:
   ```powershell
   Copy-Item apps\api\.env.example apps\api\.env
   ```
2. Set `OPENAI_API_KEY` in `apps/api/.env`.
3. Start API: `pnpm dev:api`.
4. Start web: `pnpm dev:web`.

| Setting | Value |
|---|---|
| Frontend packages | `@copilotkit/react-core`, `@copilotkit/react-ui` |
| Runtime package | `@copilotkit/runtime` |
| Default dev endpoint | `/api/copilotkit` (proxied to local API) |
| Override endpoint | `VITE_COPILOT_RUNTIME_URL` |

---

## ðŸŽ¨ Cross-Device UI

The UI is modified from one place:

- `apps/web/src/device.tsx` â€” detects `mobile/tablet/desktop`.
- `apps/web/src/styles.css` â€” responsive layout and safe-area behavior.
- `apps/web/src/*` components â€” shared screens and interactions.

> [!TIP]
> Prefer changing shared components/CSS before adding device-specific forks.

---

## ðŸ› ï¸ Known Dev Issues & Fixes

<details open>
<summary><strong>Common errors and solutions</strong></summary>

<br/>

| Symptom | Likely cause | Fix |
|---|---|---|
| `Failed to resolve import "@copilotkit/react-core"` / `@copilotkit/react-ui` | Dependencies missing/not linked | Run `pnpm install` at repo root. If needed: `pnpm --filter @helm/web add @copilotkit/react-core @copilotkit/react-ui`. |
| `Cannot find package 'dotenv'` in `apps/api` | API deps missing | Run `pnpm install`, or `pnpm --filter @helm/api add dotenv express cors openai @copilotkit/runtime tsx`. |
| Copilot popup not visible | Runtime unreachable or no API key | Set `OPENAI_API_KEY` in `apps/api/.env`; confirm `http://localhost:8787/api/copilotkit`. UI still loads without runtime. |
| `Expected 1-2 arguments, but got 3` in API handler | CopilotKit handler signature mismatch | Use `return handler(req, res);` in `apps/api/src/index.ts`. |
| `ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL` / missing node_modules | Interrupted or filtered install | Run full `pnpm install` from repo root. |
| Vite/PostCSS parse error with odd leading character | UTF-8 BOM in file | Re-save file as UTF-8 without BOM. |
| Vite build/dev hangs or times out | Stale Node/Vite process or env issue | Stop Node processes, retry `pnpm install`, then `pnpm --filter @helm/web dev` or `build`. |

</details>

---

## Redesign & Fixes

Same product, same screens and the same flow as the original (Chat first; Chat, Activity, Ideas, Goals, Apps). What changed:

| Area | What changed |
|---|---|
| **Look** | New calm palette (warm sand + teal), friendlier type (Plus Jakarta Sans), larger text and tap targets, labelled navigation. All colours are tokens in `apps/web/src/styles.css`. |
| **Layout** | On wide screens the same destinations and side chats sit in a sidebar; phones keep the bottom navigation. |
| **Real AI chat** | The main chat uses a real model with tools (`ai.ts`, `agent.ts`) built on the app's existing functions: read/search mail, draft email, propose event, create goal, track a website, remember, open a screen. Emails and calendar changes always become an approval card first. |
| **AI providers** | Picks automatically: Claude (when hosted as a Claude artifact), OpenAI via `POST /api/chat` (set `OPENAI_API_KEY` in `apps/api/.env`), or the original scripted replies. |
| **Approvals do things** | Approving an event adds it to the calendar; approving an email marks it sent (sample workspace until Gmail is connected). |
| **Performance** | CopilotKit loads only when its runtime is usable: main bundle 4.06 MB â†’ ~430 KB. `pnpm --filter @helm/web build:static` builds a host-anywhere version. |
| **Fixes** | No blocking 503 banner without an API key; Copilot bubble no longer covers the mobile nav; "$1,000" text; duplicate status card. |

---

## âš ï¸ Caveats

> [!WARNING]
> **Platform build requirements**
> - iOS/macOS packaging requires macOS + Xcode + Apple signing.
> - Windows/Linux native builds should be done on their OS or CI runners.

> [!IMPORTANT]
> **Runtime & data**
> - CopilotKit requires a reachable runtime endpoint and `OPENAI_API_KEY`.
> - Current workspace data is local/mock; real cross-device sync needs backend auth + database.

> [!CAUTION]
> **Native capabilities**
> - Camera, push notifications, deep file access, background tasks etc. require Capacitor/Tauri plugins and per-platform testing.

---

<div align="center">
  <sub>Helm monorepo â€” built for cross-device iteration from a single UI codebase.</sub>
</div>





Read Docs/implement.md.


