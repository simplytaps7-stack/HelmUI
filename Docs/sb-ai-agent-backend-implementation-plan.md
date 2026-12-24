# Full AI Agent Backend Implementation Plan — Domain 2 Small Business (Backend only)

**Branch:** `Domain-Plan-02-Small-Business-Workspace`  
**Reference:** `Domain-Plan-08-Lawer-AI-Agent-Workspace` (full AI agent backend)  
**Domain:** Small Businesses & Professionals — backend only (no UI changes)  
**Status:** PLANNED / NOT STARTED (gate required before implementation)  
**Gate rule:** Follow `Docs/implement.md` — no code/schema/migrations/routes/tests before this plan doc is aligned to the current approved step. `Plan_Backend.md` is read-only (never change).

---

## 1. Current state — Domain 2 (backend)

| Category | Present | Missing |
|----------|---------|---------|
| AI libs | `push.ts` | `observability.ts`, `self-improve.ts`, `re-areas.ts`, `re-crm-sync.ts`, `re-lead-commands.ts`, `re-lead-tools.ts`, `re-lead-workflows.ts`, `re-live.ts`, `re-map.ts`, `re-ops.ts` |
| AI routes | `re-leads.ts` | `feedback.ts`, `re-deals.ts`, `re-ops.ts`, `re-properties.ts`, `re-team.ts`, `re-webhooks.ts`, `workspace-settings.ts` |
| AI migrations | (none specific) | `0027`–`0038` range |
| AI tests | (none specific) | `payload_api/re_leads/test_re_*.py`, `payload_api/re_ops/test_re_ops.py`, `payload_api/feedback/test_feedback.py` |

---

## 2. Missing AI backend techs — Small Business domain mapping

Small Business mapping of lawyer `re-*` to small-business equivalents:

| Lawyer (real-estate) | Small Business equivalent | Purpose |
|---------------------|--------------------------|---------|
| `re-leads.ts` | `sb-leads.ts` | Lead/CRM CRUD (already present — keep) |
| `re-deals.ts` | `sb-deals.ts` | Deals pipeline API |
| `re-properties.ts` | `sb-properties.ts` | Business locations/properties API |
| `re-team.ts` | `sb-team.ts` | Staff/team access API |
| `re-ops.ts` | `sb-ops.ts` | Business operations engine |
| `re-webhooks.ts` | `sb-webhooks.ts` | Webhooks |
| `feedback.ts` | `sb-feedback.ts` | Customer feedback CRUD + audience |
| `re-lead-tools.ts` | `sb-lead-tools.ts` | Lead AI tools (agent tool registry) |
| `re-lead-workflows.ts` | `sb-lead-workflows.ts` | Lead automation workflows |
| `re-crm-sync.ts` | `sb-crm-sync.ts` | CRM native sync |
| `re-live.ts` | `sb-live.ts` | Live agent/chat |
| `re-map.ts` | `sb-map.ts` | Service-area map |
| `re-areas.ts` | `sb-areas.ts` | Area data |

### 2.1 New lib files (apps/api/src/lib/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `observability.ts` | 69 lines | Structured observability baseline |
| `self-improve.ts` | 220 lines | Self-improvement / safety evals |
| `sb-areas.ts` | 17 lines | Service-area data |
| `sb-crm-sync.ts` | 92 lines | CRM native sync |
| `sb-lead-commands.ts` | 259 lines | Lead chat commands |
| `sb-lead-tools.ts` | 970 lines | Lead AI tools (agent tool registry) |
| `sb-lead-workflows.ts` | 563 lines | Lead automation workflows |
| `sb-live.ts` | 54 lines | Live agent |
| `sb-map.ts` | 79 lines | Service-area map |
| `sb-ops.ts` | 698 lines | Business operations engine |

Modified lib files: `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

### 2.2 New route files (apps/api/src/routes/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `sb-feedback.ts` | 124 lines | Customer feedback CRUD + audience |
| `sb-deals.ts` | 66 lines | Deals pipeline API |
| `sb-ops.ts` | 15 lines | Ops route |
| `sb-properties.ts` | 64 lines | Business locations API |
| `sb-team.ts` | 58 lines | Staff/team access API |
| `sb-webhooks.ts` | 83 lines | Webhooks |
| `workspace-settings.ts` | 135 lines | Workspace settings API |

Modified route files: `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9)

### 2.3 New DB migrations (apps/api/src/db/migrations/)

| Migration | Purpose |
|-----------|---------|
| `0027_sb_properties_deals_team.sql` | Properties, deals, team tables |
| `0028_sb_lead_model_v2.sql` | Lead model v2 |
| `0029_sb_lead_automation_pause.sql` | Lead automation pause |
| `0030_sb_lead_settings.sql` | Lead settings |
| `0031_sb_lead_cadence.sql` | Lead cadence |
| `0032_sb_lead_notifications.sql` | Lead notifications |
| `0033_sb_team_access.sql` | Team access |
| `0034_sb_web_push.sql` | Web push |
| `0035_sb_maintenance.sql` | Maintenance |
| `0036_sb_records.sql` | Records |
| `0037_sb_feedback.sql` | Feedback |
| `0038_sb_feedback_audience.sql` | Feedback audience |

Migration 0026: check existing `0026` on domain 2 before adding `0027`.

### 2.4 New test files (payload_api/)

| Test file | Purpose |
|-----------|---------|
| `payload_api/feedback/test_sb_feedback.py` | Small business feedback tests |
| `payload_api/sb_leads/test_env_config.py` | Env config |
| `payload_api/sb_leads/test_sb_lead_replies.py` | Lead replies |
| `payload_api/sb_leads/test_sb_ai_call.py` | AI call |
| `payload_api/sb_leads/test_sb_ai_replies.py` | AI replies |
| `payload_api/sb_leads/test_sb_analytics.py` | Analytics |
| `payload_api/sb_leads/test_sb_approval.py` | Approval |
| `payload_api/sb_leads/test_sb_cadence.py` | Cadence |
| `payload_api/sb_leads/test_sb_channels.py` | Channels |
| `payload_api/sb_leads/test_sb_chat_commands.py` | Chat commands |
| `payload_api/sb_leads/test_sb_crm_native.py` | CRM native |
| `payload_api/sb_leads/test_sb_deal_flow.py` | Deal flow |
| `payload_api/sb_leads/test_sb_enrichment.py` | Enrichment |
| `payload_api/sb_leads/test_sb_gods_eye.py` | God's eye |
| `payload_api/sb_leads/test_sb_lead_tools.py` | Lead tools |
| `payload_api/sb_leads/test_sb_leads.py` | Leads |
| `payload_api/sb_leads/test_sb_live_agent.py` | Live agent |
| `payload_api/sb_leads/test_sb_llm_fallback.py` | LLM fallback |
| `payload_api/sb_leads/test_sb_m22.py` | M22 |
| `payload_api/sb_leads/test_sb_m28_m29.py` | M28/M29 |
| `payload_api/sb_leads/test_sb_observability.py` | Observability |
| `payload_api/sb_leads/test_sb_outreach.py` | Outreach |
| `payload_api/sb_leads/test_sb_push.py` | Push |
| `payload_api/sb_leads/test_sb_rules.py` | Rules |
| `payload_api/sb_leads/test_sb_safety_evals.py` | Safety evals |
| `payload_api/sb_leads/test_sb_self_improve.py` | Self-improve |
| `payload_api/sb_leads/test_sb_settings.py` | Settings |
| `payload_api/sb_leads/test_sb_settings_reset.py` | Settings reset |
| `payload_api/sb_leads/test_sb_notifications.py` | Notifications |
| `payload_api/sb_leads/test_sb_voice.py` | Voice |
| `payload_api/sb_leads/test_sb_workflows.py` | Workflows |
| `payload_api/sb_ops/test_sb_ops.py` | Ops |

---

## 3. Implementation order (backend slices only)

### Phase A — Foundation infra

**A1. Observability lib** — `apps/api/src/lib/observability.ts`
- Request IDs, structured pino logs, rate limits, CSRF/errors
- Depends on: existing Step 12 security controls

**A2. Self-improve lib** — `apps/api/src/lib/self-improve.ts`
- Self-improvement / safety evals
- Depends on: observability

**A3. Feedback route + lib** — `apps/api/src/routes/sb-feedback.ts` + migrations `0037_sb_feedback.sql`, `0038_sb_feedback_audience.sql`
- Customer feedback CRUD + audience
- Depends on: self-improve

### Phase B — Small Business lead domain

**B1. Lead data model migrations** — `0027_sb_properties_deals_team.sql`, `0028_sb_lead_model_v2.sql`, `0030_sb_lead_settings.sql`, `0031_sb_lead_cadence.sql`, `0033_sb_team_access.sql`

**B2. Lead lib files** — `sb-areas.ts`, `sb-crm-sync.ts`, `sb-lead-commands.ts`, `sb-lead-tools.ts`, `sb-lead-workflows.ts`, `sb-live.ts`, `sb-map.ts`, `sb-ops.ts`

**B3. Lead routes** — `sb-leads.ts` (exists), `sb-deals.ts`, `sb-properties.ts`, `sb-team.ts`, `sb-ops.ts`, `sb-webhooks.ts`

**B4. Automation pause + settings + notifications** — `0029_sb_lead_automation_pause.sql`, `0032_sb_lead_notifications.sql`, `0034_sb_web_push.sql`, `0035_sb_maintenance.sql`, `0036_sb_records.sql`

**B5. Lead tests** — `payload_api/sb_leads/test_sb_*.py` + `payload_api/sb_ops/test_sb_ops.py`

### Phase C — Modified/existing files

**C1. Lib modifications** — `ai.ts`, `data-retention.ts`, `executors.ts`, `harness2-playbooks.ts`, `playbook-schedule.ts`, `worker.ts`, `workflow-runs.ts`

**C2. Route modifications** — `agent-tools.ts`, `auth.ts`, `browser-sessions.ts`, `chat-v1.ts`, `computer-sessions.ts`, `health.ts`, `me.ts`, `notifications.ts`, `shell.ts`, `workspace-settings.ts`

---

## 4. Step entries for Docs/steps.md

Add section **"Full AI Agent Backend — Domain 2 Small Business (backend only)"**:

```
## Full AI Agent Backend — Phase A1: Observability lib (Domain 2)

> Scope (smallest complete): additive `apps/api/src/lib/observability.ts`; no DB/migration; no new route; backend only, no UI.
> Gate: docs aligned before code; no Plan_Backend.md changes.

1. Lib: implement observability.ts.
2. Static: `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build`.
3. Test: `payload_api/sb_leads/test_sb_observability.py` smoke; regression Step 11/12/13/14/15/16.
4. Evidence in Docs/test.md, status in Docs/implement.md.
```

(Repeat for A2–C2 with small-business file scope.)

---

## 5. Test entries for Docs/test.md

Add section **"Full AI Agent Backend — Domain 2 Small Business"** table:

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|----|------|-----------------|----------|--------|-----------------|
| SB-01 | Observability smoke | `payload_api/sb_leads/test_sb_observability.py` | All pass | [ ] | New |
| SB-02 | Lead tools smoke | `payload_api/sb_leads/test_sb_lead_tools.py` | All pass | [ ] | New |
| SB-03 | Lead workflows smoke | `payload_api/sb_leads/test_sb_workflows.py` | All pass | [ ] | New |
| SB-04 | Self-improve smoke | `payload_api/sb_leads/test_sb_self_improve.py` | All pass | [ ] | New |
| SB-05 | Live agent smoke | `payload_api/sb_leads/test_sb_live_agent.py` | All pass | [ ] | New |
| SB-XX | Regression Step 11 | `payload_api/step11/test_step11.py` | 12/12 PASS | [ ] | Regression |
| SB-XX | Static | `pnpm --filter @helm/api typecheck && build` | Both pass | [ ] | Each slice |

---

## 6. Progress tracking for Docs/implement.md

```
## Full AI Agent Backend — Domain 2 Small Business (PLANNED, backend only, not started)

### Missing techs
- Lib: observability.ts, self-improve.ts, sb-areas.ts, sb-crm-sync.ts, sb-lead-commands.ts, sb-lead-tools.ts, sb-lead-workflows.ts, sb-live.ts, sb-map.ts, sb-ops.ts
- Routes: sb-feedback.ts, sb-deals.ts, sb-ops.ts, sb-properties.ts, sb-team.ts, sb-webhooks.ts, workspace-settings.ts
- Migrations: 0027–0038 (sb_*)
- Tests: payload_api/sb_leads/test_sb_*.py, payload_api/sb_ops/test_sb_ops.py, payload_api/feedback/test_sb_feedback.py

### Implementation order: Phase A → Phase B → Phase C
### Status: PLANNED — awaiting explicit go-ahead per slice.
```

---

## 7. Constraints / non-negotiables (from implement.md)

- **Additive only:** Steps 0–20 remain signed off; do not modify existing signed-off behavior.
- **Backend only:** No UI/frontend changes. Libs, routes, migrations, tests only.
- **No new orchestration engine:** No LangGraph, Temporal, Hermes, or second tool registry/worker. Reuse existing DB+worker, agent-runtime, Step 3 approvals/audits, Step 11 tool registry.
- **No Plan_Backend.md changes** unless user explicitly says ok.
- **Owner-scope:** All new routes/tables owner-scoped by `user_id`; unauth → 401; cross-user → 404.
- **No fake persistence:** No fabricated events/evidence/outcomes.
- **Gate per slice:** docs aligned → code → static → tests → evidence → implement.md update → user sign-off → next slice.

---

**Next step:** User must explicitly authorize the first slice (recommend Phase A1: Observability lib) before any code is written.
