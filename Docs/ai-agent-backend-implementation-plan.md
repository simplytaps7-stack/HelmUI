# Full AI Agent Backend Implementation Plan — Education Branch

**Branch:** `Domain-Plan-01-Education-Student-Workspace`  
**Source:** `Domain-Plan-08-Lawer-AI-Agent-Workspace` (full AI agent backend reference)  
**Status:** PLANNED / NOT STARTED (gate required before implementation)  
**Gate rule:** Follow `Docs/implement.md` — no code/schema/migrations/routes/tests before this plan doc is aligned to the current approved step. `Plan_Backend.md` is read-only (never change).

---

## 1. Current state — Education branch (has base AI infra)

The education branch already implements the core AI agent backend foundation (Steps 0–20 signed off):

- **Lib:** `agent-runtime.ts`, `executors.ts`, `harness2.ts`, `playbook-schedule.ts`, `workflow-runs.ts`, `worker.ts`, `ai.ts`, `data-retention.ts`, `approval-policy.ts`, `auto-record.ts`, `browser-worker.ts`, `business-document-classifier.ts`, `connectors.ts`, `document-*`, `execution-router.ts`, `file-storage.ts`, `ideas.ts`, `jobs.ts`, `kde-control.ts`, `net-guard.ts`, `ocr-*`, `playbook-cache.ts`, `procedure-skills.ts`, `provenance.ts`, `skill-management.ts`, `skills.ts`, `sync-jobs.ts`, `untrusted.ts`
- **Routes:** `agent.ts`, `agent-tools.ts`, `auth.ts`, `chat.ts`, `chat-v1.ts`, `execution.ts`, `playbooks.ts`, `workflow-runs.ts`, `connections.ts`, `mail.ts`, `calendar.ts`, `files.ts`, `tasks.ts`, `goals.ts`, `ideas.ts`, `notifications.ts`, `search.ts`, `threads.ts`, `browser-sessions.ts`, `computer-sessions.ts`, `computer.ts`, `shell.ts`, `me.ts`, `health.ts`
- **DB migrations:** `0000`–`0026_user_role.sql` (incl. `0024_re_leads.sql`, `0025_dev_ai_usage.sql`)
- **Tests:** `payload_api/step*/test_step*.py`, `payload_api/workflow_step*/test_workflow_step*.py`, `payload_api/step17/test_step17.py`, `payload_api/step18/test_step18.py`, `payload_api/step19/test_step19.py`, `payload_api/step20/test_step20.py`, `payload_api/docproc/test_*.mjs|ts`, `payload_api/email/test_email_management_e2e.mjs`, `payload_api/harness2/test_harness2.py`, etc.

---

## 2. Missing — Full AI agent backend techs (present on lawyer branch, absent on education)

### 2.1 New lib files (apps/api/src/lib/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `observability.ts` | 69 lines | Structured observability baseline (request IDs, pino logs, rate limits, CSRF/errors) — extends Step 12 |
| `push.ts` | 35 lines | Push notification service |
| `re-areas.ts` | 17 lines | Real-estate area data |
| `re-crm-sync.ts` | 92 lines | CRM native sync |
| `re-lead-commands.ts` | 259 lines | Lead chat commands |
| `re-lead-tools.ts` | 970 lines | Lead AI tools (agent tool registry for leads) |
| `re-lead-workflows.ts` | 563 lines | Lead automation workflows |
| `re-live.ts` | 54 lines | Live agent (real-time) |
| `re-map.ts` | 79 lines | Map / area view |
| `re-ops.ts` | 698 lines | Real-estate operations engine |
| `self-improve.ts` | 220 lines | Self-improvement / safety evals |

Modified lib files on lawyer branch: `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

### 2.2 New route files (apps/api/src/routes/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `feedback.ts` | 124 lines | Feedback CRUD + audience |
| `re-deals.ts` | 66 lines | Deals API |
| `re-leads.ts` | 460 lines | Leads CRUD + automation + chat |
| `re-ops.ts` | 15 lines | Ops route |
| `re-properties.ts` | 64 lines | Properties API |
| `re-team.ts` | 58 lines | Team access API |
| `re-webhooks.ts` | 83 lines | Webhooks (Telegram, etc.) |
| `workspace-settings.ts` | 135 lines | Workspace settings API |

Modified route files on lawyer branch: `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9)

### 2.3 New DB migrations (apps/api/src/db/migrations/)

| Migration | Purpose |
|-----------|---------|
| `0027_re_properties_deals_team.sql` | Properties, deals, team tables |
| `0028_re_lead_model_v2.sql` | Lead model v2 |
| `0029_lead_automation_pause.sql` | Lead automation pause |
| `0030_lead_settings.sql` | Lead settings |
| `0031_re_lead_cadence.sql` | Lead cadence |
| `0032_re_lead_telegram.sql` | Lead Telegram integration |
| `0033_re_team_access.sql` | Team access |
| `0034_web_push.sql` | Web push |
| `0035_maintenance.sql` | Maintenance |
| `0036_re_records.sql` | Records |
| `0037_feedback.sql` | Feedback |
| `0038_feedback_audience.sql` | Feedback audience |

Also: `0026_re_workspace_role.sql` exists on both branches (education has `0026_user_role.sql` instead — different).

### 2.4 New test files (payload_api/)

| Test file | Purpose |
|-----------|---------|
| `payload_api/feedback/test_feedback.py` | Feedback tests |
| `payload_api/re_leads/test_env_config.py` | Env config |
| `payload_api/re_leads/test_re_agent_replies.py` | Agent replies |
| `payload_api/re_leads/test_re_ai_call.py` | AI call |
| `payload_api/re_leads/test_re_ai_replies.py` | AI replies |
| `payload_api/re_leads/test_re_analytics.py` | Analytics |
| `payload_api/re_leads/test_re_approval.py` | Approval |
| `payload_api/re_leads/test_re_cadence.py` | Cadence |
| `payload_api/re_leads/test_re_channels.py` | Channels |
| `payload_api/re_leads/test_re_chat_commands.py` | Chat commands |
| `payload_api/re_leads/test_re_crm_native.py` | CRM native |
| `payload_api/re_leads/test_re_deal_flow.py` | Deal flow |
| `payload_api/re_leads/test_re_enrichment.py` | Enrichment |
| `payload_api/re_leads/test_re_gods_eye.py` | God's eye |
| `payload_api/re_leads/test_re_lead_tools.py` | Lead tools |
| `payload_api/re_leads/test_re_leads.py` | Leads |
| `payload_api/re_leads/test_re_live_agent.py` | Live agent |
| `payload_api/re_leads/test_re_llm_fallback.py` | LLM fallback |
| `payload_api/re_leads/test_re_m22.py` | M22 |
| `payload_api/re_leads/test_re_m28_m29.py` | M28/M29 |
| `payload_api/re_leads/test_re_observability.py` | Observability |
| `payload_api/re_leads/test_re_outreach.py` | Outreach |
| `payload_api/re_leads/test_re_push.py` | Push |
| `payload_api/re_leads/test_re_rules.py` | Rules |
| `payload_api/re_leads/test_re_safety_evals.py` | Safety evals |
| `payload_api/re_leads/test_re_self_improve.py` | Self-improve |
| `payload_api/re_leads/test_re_settings.py` | Settings |
| `payload_api/re_leads/test_re_settings_reset.py` | Settings reset |
| `payload_api/re_leads/test_re_telegram.py` | Telegram |
| `payload_api/re_leads/test_re_voice.py` | Voice |
| `payload_api/re_leads/test_re_workflows.py` | Workflows |
| `payload_api/re_ops/test_re_ops.py` | Ops |

Plus UI helper scripts: `payload_api/re_leads/ui_m*.cjs`

---

## 3. Implementation order (smallest complete slices first)

Per project convention, implement additive slices, one at a time, with gate docs + tests before code. Order:

### Phase A — Foundation infra (lib + routes that other slices depend on)

**A1. Observability lib** — `apps/api/src/lib/observability.ts`
- Request IDs, structured pino logs, rate limits, CSRF/errors
- Depends on: existing Step 12 security controls

**A2. Push lib** — `apps/api/src/lib/push.ts`
- Push notification service
- Depends on: observability

**A3. Self-improve lib** — `apps/api/src/lib/self-improve.ts`
- Self-improvement / safety evals
- Depends on: observability, push

**A4. Feedback route + lib** — `apps/api/src/routes/feedback.ts` + migrations `0037_feedback.sql`, `0038_feedback_audience.sql`
- Feedback CRUD + audience
- Depends on: self-improve (safety evals for feedback content)

### Phase B — Real-estate lead domain (the core AI agent backend)

**B1. Lead data model migrations** — `0027_re_properties_deals_team.sql`, `0028_re_lead_model_v2.sql`, `0030_lead_settings.sql`, `0031_re_lead_cadence.sql`, `0033_re_team_access.sql`
- Properties, deals, team, leads v2, settings, cadence, team access

**B2. Lead lib files** — `re-areas.ts`, `re-crm-sync.ts`, `re-lead-commands.ts`, `re-lead-tools.ts`, `re-lead-workflows.ts`, `re-live.ts`, `re-map.ts`, `re-ops.ts`
- Lead tools (970 lines — largest single lib), workflows, ops engine, CRM sync, commands, live agent, map, areas

**B3. Lead routes** — `re-leads.ts`, `re-deals.ts`, `re-properties.ts`, `re-team.ts`, `re-ops.ts`, `re-webhooks.ts`
- `re-leads.ts` (460 lines — largest route), deals, properties, team, ops, webhooks

**B4. Lead automation pause + settings + Telegram** — `0029_lead_automation_pause.sql`, `0032_re_lead_telegram.sql`, `0034_web_push.sql`, `0035_maintenance.sql`, `0036_re_records.sql`
- Automation pause, Telegram, web push, maintenance, records

**B5. Lead tests** — `payload_api/re_leads/test_re_*.py` (26 files) + `payload_api/re_ops/test_re_ops.py`

### Phase C — Modified/existing files (backport lawyer branch changes)

**C1. Lib modifications** — `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

**C2. Route modifications** — `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9), `workspace-settings.ts` (new)

---

## 4. Step entries for Docs/steps.md

Add a new section: **"Full AI Agent Backend (education domain)"** with sub-sections A1–B5, each following the steps.md convention:

```
## Full AI Agent Backend — Phase A1: Observability lib

> Scope (smallest complete): additive `apps/api/src/lib/observability.ts`; no DB/migration; no new route; reuses existing pino logger + Step 12 rate-limit/CSRF.
> Gate: docs aligned before code; no Plan_Backend.md changes.

1. Lib: implement observability.ts (request IDs, pino structured logs, rate-limit hooks, CSRF/error redaction).
2. Static: `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build`.
3. Test: `payload_api/re_leads/test_re_observability.py` smoke; regression Step 11/12/13/14/15/16.
4. Evidence in Docs/test.md, status in Docs/implement.md.
```

(Repeat for A2–B5 with file-specific scope.)

---

## 5. Test entries for Docs/test.md

Add a new section **"Full AI Agent Backend — Education"** with a table per slice:

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|----|------|-----------------|----------|--------|-----------------|
| AI-01 | Observability smoke | `payload_api/re_leads/test_re_observability.py` | All pass | [ ] | New |
| AI-02 | Lead tools smoke | `payload_api/re_leads/test_re_lead_tools.py` | All pass | [ ] | New |
| AI-03 | Lead workflows smoke | `payload_api/re_leads/test_re_workflows.py` | All pass | [ ] | New |
| AI-04 | Self-improve smoke | `payload_api/re_leads/test_re_self_improve.py` | All pass | [ ] | New |
| AI-05 | Live agent smoke | `payload_api/re_leads/test_re_live_agent.py` | All pass | [ ] | New |
| ... | (all 26 re_leads + re_ops tests) | ... | ... | [ ] | New |
| AI-XX | Regression: Step 11 | `payload_api/step11/test_step11.py` | 12/12 PASS | [ ] | Regression |
| AI-XX | Regression: Step 12 | `payload_api/step12/test_step12.py` | 12/12 PASS | [ ] | Regression |
| AI-XX | Static | `pnpm --filter @helm/api typecheck && build` | Both pass | [ ] | Each slice |

---

## 6. Progress tracking for Docs/implement.md

Add a new section:

```
## Full AI Agent Backend — Education branch (PLANNED, not started)

### Missing techs (from Domain-Plan-08-Lawer-AI-Agent-Workspace)
- Lib: observability.ts, push.ts, self-improve.ts, re-areas.ts, re-crm-sync.ts, re-lead-commands.ts, re-lead-tools.ts, re-lead-workflows.ts, re-live.ts, re-map.ts, re-ops.ts
- Routes: feedback.ts, re-deals.ts, re-leads.ts, re-ops.ts, re-properties.ts, re-team.ts, re-webhooks.ts, workspace-settings.ts
- Migrations: 0027–0038 (re_*, lead_*, feedback_*, web_push, maintenance, records)
- Tests: payload_api/re_leads/test_re_*.py (26), payload_api/re_ops/test_re_ops.py, payload_api/feedback/test_feedback.py

### Implementation order: Phase A (foundation) → Phase B (lead domain) → Phase C (modified files)
### Status: PLANNED — awaiting explicit implementation go-ahead per slice.
```

---

## 7. Constraints / non-negotiables (from implement.md)

- **Additive only:** Steps 0–20 remain signed off; do not modify existing signed-off behavior.
- **No new orchestration engine:** No LangGraph, Temporal, Hermes, or second tool registry/worker. Reuse existing DB+worker, agent-runtime, Step 3 approvals/audits, Step 11 tool registry.
- **No Plan_Backend.md changes** unless user explicitly says ok.
- **Owner-scope:** All new routes/tables owner-scoped by `user_id`; unauth → 401; cross-user → 404.
- **No fake persistence:** UI placeholders labeled; no fabricated events/evidence/outcomes.
- **Gate per slice:** docs aligned → code → static checks → tests → evidence → implement.md update → user sign-off → next slice.

---

## 8. Risks / decisions needing confirmation before coding

- **Domain fit:** The lawyer branch AI techs are real-estate domain (leads, deals, properties, CRM, Telegram). Education branch is student/teacher domain. Confirm whether to adapt re-* techs to education semantics (students/classes/assignments) or keep as-is for parity.
- **Migration 0026 conflict:** Education has `0026_user_role.sql`; lawyer has `0026_re_workspace_role.sql`. Need migration numbering strategy to avoid collision (e.g., renumber lawyer migrations to 0039+ on education branch).
- **Dependencies:** Check `apps/api/package.json` and `pnpm-lock.yaml` for any new deps lawyer branch added that education lacks.
- **Env vars:** Lawyer `.env.example` (+50 lines) may add required env vars; confirm which are needed vs optional.

---

**Next step:** User must explicitly authorize the first slice (recommend Phase A1: Observability lib) before any code is written.
