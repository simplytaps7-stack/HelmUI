# Job Search Agent — Implementation Plan (JustHireMe-integrated)

**Branch:** `Domain-Plan-07-AI_Job_search_Apply_Agent-Workspace`  
**Status:** PLAN (docs only). No code, schema, migration, route, test, or tracker change is made by this file.  
**Gate:** Per `Docs/implement.md` rules, no implementation for a step happens before the step document is prepared and aligned to the current approved step. Evidence goes to `Docs/test.md`/`Docs/book-api.md`; sign-off to `Docs/approve.md` only on real user instruction.

---

## 1. Product concept

**AI Job Search Agent** — an AI-powered career operations assistant that helps job seekers discover, rank, apply to, and track job opportunities while staying in control of every application.

- **Job seeker:** Spend less time hunting boards, tailoring resumes, and writing cover letters; get ranked, ready-to-apply opportunities.
- **The AI agent:** Handles repetitive coordination (scraping, ranking, document tailoring, outreach drafting) while the job seeker retains control over what gets applied to and sent.
- **Positioning:** Not a job board or auto-apply spam tool. Central job: help the person get hired through curated, evidence-backed opportunities with human approval at every send.

**Job Agent Lifecycle (from JustHireMe):**
1. **Discovery** — scrape/monitor job boards, free sources, company watchlists → leads
2. **Profile ingestion** — resume/GitHub/LinkedIn/documents → candidate profile
3. **Fit scoring** — deterministic rubric + LLM calibration → 0–100 fit score per lead
4. **Quality gate** — filter boilerplate/stale/spam leads
5. **Document generation** — tailored resume/cover letter, contact lookup, PDF rendering
6. **Apply & track** — draft application materials, user approves sends, track status/outcomes
7. **Feedback loop** — outcomes inform future scoring and rankings

---

## 2. What EXISTS on this branch (assessed)

| Component | Evidence |
|-----------|----------|
| Agent backend engine | Present across ALL branches: `agent-runtime.ts`, `agent-tools.ts`, routes `/v1/agent/*`, tables `agentRuns/agentRunCycles/agentRunEvents/agentToolRuns/actions/actionAudits`, worker `agent.run` job |
| Jobs route stub | `apps/api/src/routes/jobs.ts` exists on this branch |
| Migrations | Through `0038_feedback_audience.sql` (shared base) |
| Docs tracking | `Docs/status.md` (root), `Docs/book-api.md`, `Docs/future_plan.md`, `Docs/implement.md` — all currently Real-Estate branded; status header names Domain-Plan-04 RE |
| Platform | Steps 4–12 signed off; Steps 13–16 workflow engine signed off; Hachi H1 12/12; Safety Sentinel Step 17/18 |
| Agent gaps (universal across branches) | No per-user tool permissions, no per-run cost/budget, no structured memory, no memory injection into LLM, no tool-result streaming, no sandboxing, no eval framework, no multi-agent, no human-in-loop tool selection, no cost attribution |

**What is MISSING on this branch (the target of this plan):**
- Job search domain routes (`/v1/jobs/*` beyond stub), opportunity/lead tables, ranking/scoring, quality gate, profile ingestion, document generation, apply tracking, MCP server, evals

---

## 3. Target state

A React-based **Job Search Agent workspace** (`apps/web/src/job-search/`) that:

- **Discover:** Scrape/monitor job boards and free sources → inbox of leads (opportunities)
- **Ingest:** Upload/parse resume + LinkedIn/GitHub → candidate profile
- **Rank:** Deterministic rubric + optional LLM calibration → fit score per lead, match points + gaps
- **Gate:** Quality gate filters boilerplate/stale/spam; hot-lead threshold
- **Generate:** Tailored resume/cover letter per lead, contact lookup, PDF rendering, versioned assets
- **Apply:** Draft application materials → user approves each send → track status/outcome
- **Feedback:** Application outcomes inform future scoring/rankings

The agent orchestrates discovery → scoring → generation → draft-apply with human approval at every external send.

---

## 4. Backend slices (implementation order)

### Slice J-B1 — Opportunity/lead data model + discovery API
**Goal:** Store job leads and provide discovery endpoints.
- New tables (additive migration): `opportunities` (job_id, title, company, url, platform, status, score, signal_score, seniority_level, location, reason, created_at), `applications` (job_id, status, documents, outcome, notes), `profile` (candidate profile fields), `discovery_runs`, `search_boards`/company watchlists
- API: `GET/POST /v1/jobs/opportunities` (list + filter), `GET /v1/jobs/opportunities/:id` (full detail), `POST /v1/jobs/discover` (trigger board scan), `GET /v1/jobs/discovery-runs` (list runs)
- Reuse existing owner-scoping + Zod validation pattern
- **Verification:** smoke tests for CRUD + owner isolation + quality gate filter

### Slice J-B2 — Profile ingestion
**Goal:** Build candidate profile from resume/GitHub/LinkedIn/documents.
- Reuse JustHireMe `profile/` patterns: `ingestor.py`, `github_ingestor.py`, `linkedin_parser.py`, `ingest_documents.py`, `normalization.py`
- New tables: `candidate_profiles`, `ingestion_jobs`
- API: `POST /v1/jobs/profile/upload` (resume/documents), `POST /v1/jobs/profile/ingest-github`, `GET /v1/jobs/profile` (current profile)
- **Verification:** smoke tests for profile create/load + ingestion job status

### Slice J-B3 — Ranking/fit scoring (JustHireMe core)
**Goal:** Score each opportunity against the candidate profile.
- Port JustHireMe `ranking/` patterns: `scoring_engine.py`, `evaluator.py`, `semantic.py`, `feedback_ranker.py`, `taxonomy.py`
- Deterministic rubric + optional LLM calibration; hard seniority/field caps; proof text (match_points/gaps); preference nudges
- API: `POST /v1/jobs/score/:opportunity_id`, `GET /v1/jobs/ranked` (ranked list for dashboard)
- Store score + match_points + gaps per lead
- **Verification:** smoke tests for deterministic score bounds + seniority caps + LLM calibration toggle

### Slice J-B4 — Quality gate (JustHireMe core)
**Goal:** Filter boilerplate/stale/spam leads before ranking.
- Port JustHireMe `discovery/quality_gate.py` patterns: boilerplate signatures, red flags, senior flags, HOT_LEAD_THRESHOLD
- API: `GET /v1/jobs/quality-gate/:opportunity_id`, auto-apply gate on discovery ingest
- **Verification:** smoke tests for boilerplate rejection + hot-lead flagging

### Slice J-B5 — Document generation + contact lookup (JustHireMe core)
**Goal:** Tailored resume/cover letter + outreach draft per lead.
- Port JustHireMe `generation/` patterns: `generator.py`, `contact_lookup.py`, `pdf_renderer.py`, `orchestrator.py`
- Versioned PDF assets per job_id (resume_vN.pdf, cover_letter_cl_vN.pdf)
- API: `POST /v1/jobs/generate/:opportunity_id`, `GET /v1/jobs/generated/:id`, `POST /v1/jobs/contacts/lookup`
- **Verification:** smoke tests for PDF generation + versioning + contact lookup

### Slice J-B6 — Apply tracking + feedback loop
**Goal:** Track application status and outcomes; feed back to ranking.
- Tables: `applications`, `application_outcomes`, `feedback_scores`
- API: `POST /v1/jobs/applications`, `PATCH /v1/jobs/applications/:id`, `GET /v1/jobs/applications`, `POST /v1/jobs/feedback`
- Feedback influences `feedback_ranker` (JustHireMe pattern)
- **Verification:** smoke tests for application lifecycle + feedback → score adjustment

### Slice J-B7 — Agent orchestration (one agent, hybrid mode)
**Goal:** Single Helm agent runs discovery → score → generate → draft-apply cycles.
- Register job-search tools in agent manifest (filtered, no real-estate `lead_*` tools): `discover_jobs`, `score_opportunity`, `generate_documents`, `draft_application`, `lookup_contacts`
- Agent runs in hybrid mode: autonomous for read/score/generate; approval-gated for sends/applications
- Agent writes results to `opportunities`/`applications` + activity feed
- **Verification:** E2E smoke: discover → score → generate → draft → user approve → submit record

### Slice J-B8 — MCP server exposure
**Goal:** Expose job-search agent tools as MCP stdio tools (JustHireMe `mcp_server.py` pattern).
- MCP tools: `score_job_fit`, `evaluate_lead_quality`, `extract_lead_intel` (adapted to job search)
- **Verification:** MCP initialize/tools-list/tools-call smoke

---

## 5. Frontend slices (React workspace)

### Slice J-F1 — React workspace shell + dashboard
- `apps/web/src/job-search/Workspace.tsx`, `Dashboard.tsx`, `OpportunitiesView.tsx`, `ApplyJobView.tsx`, `ProfileView.tsx`, styles
- Rewire `App.tsx` to render job-search landing/workspace (auth required)
- Dashboard: active applications, ranked opportunities, pending approvals, activity feed, fit-score distribution
- **Verification:** `pnpm --filter @helm/web typecheck && build`; dashboard loads with auth

### Slice J-F2 — Discovery & opportunity inbox
- Board/free-source scan trigger, watchlist management, opportunity table (title/company/platform/score/location/status), quality-gate badges, hot-lead flags
- **Verification:** UI smoke per tab loads; scan trigger shows run status

### Slice J-F3 — Profile + ingestion
- Resume/document upload, GitHub/LinkedIn import, profile editor, ingestion job status
- **Verification:** profile save/load; ingestion job status transitions

### Slice J-F4 — Fit scoring + ranking view
- Ranked opportunities with match_points/gaps, seniority caps, preference nudges, score bands
- **Verification:** score bounds respected; cold leads filtered

### Slice J-F5 — Document generation + apply
- Tailored resume/cover letter preview, PDF download, versioned assets, contact lookup, draft application → approval → submit record
- **Verification:** PDF generated; draft blocked until user approve; application recorded

### Slice J-F6 — Application tracking + feedback
- Application list (status/outcome), outcome update, feedback submission → re-rank
- **Verification:** outcome change triggers re-ranking; feedback stored

---

## 6. Execution order (gated per implement.md)

| Order | Slice | Docs required first | Gate before code |
|-------|-------|---------------------|------------------|
| 1 | J-B1 Data model + discovery API | Step doc for opportunity/application schema | implement.md step alignment |
| 2 | J-B2 Profile ingestion | Step doc for profile schema + ingest API | implement.md step alignment |
| 3 | J-B3 Ranking/scoring | Step doc for scoring rubric + bounds | implement.md step alignment |
| 4 | J-B4 Quality gate | Step doc for quality-gate rules | implement.md step alignment |
| 5 | J-B5 Document generation + contacts | Step doc for generation + PDF versioning | implement.md step alignment |
| 6 | J-B6 Apply tracking + feedback | Step doc for application lifecycle | implement.md step alignment |
| 7 | J-B7 Agent orchestration | Step doc for hybrid agent cycle + tool allowlist | implement.md step alignment |
| 8 | J-B8 MCP server | Step doc for MCP tool surface | implement.md step alignment |
| 9 | J-F1..J-F6 Frontend slices | UI baseline capture + step doc per group | visual rollback rule |

**Mandatory rules:**
- No code/schema/migrations/routes/tests/tracker updates for a step before step docs prepared and aligned to approved step (`Docs/implement.md`).
- `Plan_Backend.md` read-only; do not edit.
- `Docs/implement.md` rules locked; do not add/change/remove/reword unless explicitly asked.
- Mark complete only when implemented + verified with evidence; record in `Docs/test.md`/`Docs/book-api.md`; physical sign-off in `Docs/approve.md` only from user instruction.
- No secrets committed (`.env`, keys, tokens). JustHireMe `.env.example` patterns apply.
- Visual/UI safety: capture baseline before visual changes; report affected files + what user sees + request review; revert immediately if not good; respect `prefers-reduced-motion`.

---

## 7. Verification plan (per slice)

**Static checks (every slice):**
- `pnpm --filter @helm/api typecheck`, `pnpm --filter @helm/api build`, `pnpm --filter @helm/web typecheck`

**Backend smoke (J-B1..J-B8):**
- New `payload_api/job-search/test_job_search_*.py` for opportunities/profile/scoring/gate/generation/apply/feedback/agent cycle
- Regressions: existing auth/chat/actions/tasks/calendar suites stay green

**Frontend smoke (J-F1..J-F6):**
- Playwright: dashboard loads, opportunity table from API, profile save, scoring view, PDF download, draft approve flow, outcome update + re-rank
- Physical UI sign-off only from user (`Docs/approve.md`)

---

## 8. JustHireMe patterns to port (not copy — AGPL-3.0-only license)

| JustHireMe source | HelmUI target | Porting approach |
|---|---|---|
| `backend/ranking/evaluator.py` + `scoring_engine.py` | J-B3 scoring | Re-implement rubric in TS/Python; do not copy code |
| `backend/discovery/quality_gate.py` | J-B4 quality gate | Re-implement boilerplate/red-flag rules |
| `backend/profile/*` | J-B2 ingestion | Re-implement resume/GitHub/LinkedIn parsing |
| `backend/generation/*` | J-B5 documents | Re-implement generator + PDF renderer |
| `backend/mcp_server.py` | J-B8 MCP | Re-implement stdio MCP server pattern |
| `backend/evals/harness.py` + cases | HelmUI agent evals | Add adversarial evals for job-search agent cycle |
| `backend/data/vector/embeddings.py` | Local-first search | Local embeddings for opportunity search without API key |

**License caution:** JustHireMe is AGPL-3.0-only. Do not copy its source into HelmUI. Re-implement patterns/algorithms independently.

---

## 9. Open decisions (must lock before implementation)
- **Apply automation level:** Does the agent draft applications for user approval, or can it auto-apply to pre-approved leads? Recommendation: draft + user approval for every external application/submission (human-in-loop).
- **Profile sources allowed:** Resume upload only at MVP; LinkedIn/GitHub ingestion optional later (scraping ToS considerations).
- **External apply channel:** Email/portal fill vs. just document generation + user applies manually. Recommendation: document generation + draft email; no automated portal submission at MVP.

---

## 10. Risks
- AGPL license on JustHireMe — port patterns, don't copy code.
- Job board scraping ToS/rate limits — use official APIs where available; respect robots.txt; rate-limit discovery.
- LLM calibration cost — gate expensive LLM scoring to top-K leads (JustHireMe pattern).
- Real-estate `lead_*` tools in shared agent manifest — filter out for job-search domain.
- Agent memory injection into LLM could increase token cost — enforce per-run budget.
- Background jobs in-memory only; restart leaves status — known limitation, defer persistent job store.
