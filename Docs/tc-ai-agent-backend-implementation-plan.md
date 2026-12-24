# Full AI Agent Backend Implementation Plan — Domain 3 Taxation & Auditing (Backend only)

**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Reference:** `Domain-Plan-08-Lawer-AI-Agent-Workspace` (full AI agent backend)  
**Domain:** Taxation & Auditing — backend only (no UI changes)  
**Status:** IMPLEMENTED 2026-12-24 — see Docs/implement.md "Full AI Agent Backend — Domain 3" and Docs/test.md TC-01/TC-02  
**Gate rule:** Follow `Docs/implement.md` — no code/schema/migrations/routes/tests before this plan doc is aligned to the current approved step. `Plan_Backend.md` is read-only (never change).

---

## 1. Current state — Domain 3 (backend)

Domain 3 already has most AI agent backend techs implemented (pulled from origin at commit 32f2408):

| Category | Present | Missing |
|----------|---------|---------|
| AI libs | `observability.ts`, `push.ts`, `self-improve.ts`, `re-areas.ts`, `re-crm-sync.ts`, `re-lead-commands.ts`, `re-lead-tools.ts`, `re-lead-workflows.ts`, `re-live.ts`, `re-map.ts` | `re-ops.ts` |
| AI routes | `re-deals.ts`, `re-leads.ts`, `re-properties.ts`, `re-team.ts`, `re-webhooks.ts`, `workspace-settings.ts` | `feedback.ts`, `re-ops.ts` |
| AI tests | (partial) | `payload_api/feedback/test_feedback.py`, `payload_api/re_ops/test_re_ops.py` |

Domain 3 also has existing tax-specific backend: `apps/api/src/lib/tax-case.ts`, `apps/api/src/lib/tax-intake.ts`, `apps/api/src/routes/tax-notices.ts`, `apps/api/src/routes/agent-tools.ts`, `apps/api/src/routes/chat-v1.ts`, `apps/api/src/routes/playbooks.ts`, `payload_api/tax/test_tax_agent_workspace.py`.

---

## 2. Missing AI backend techs — Taxation & Auditing domain mapping

Taxation mapping of lawyer `re-*` to tax equivalents:

| Lawyer (real-estate) | Taxation equivalent | Purpose |
|---------------------|-------------------|---------|
| `re-leads.ts` | `tc-cases.ts` | Tax case CRUD (client/case management) |
| `re-deals.ts` | `tc-audits.ts` | Audit pipeline API |
| `re-properties.ts` | `tc-entities.ts` | Tax entity/client API |
| `re-team.ts` | `tc-staff.ts` | Staff/assignee access API |
| `re-ops.ts` | `tc-ops.ts` | Tax operations engine |
| `re-webhooks.ts` | `tc-webhooks.ts` | Webhooks (filing notifications, etc.) |
| `feedback.ts` | `tc-feedback.ts` | Client feedback CRUD + audience |
| `re-lead-tools.ts` | `tc-case-tools.ts` | Case AI tools (agent tool registry) |
| `re-lead-workflows.ts` | `tc-audit-workflows.ts` | Audit automation workflows |
| `re-crm-sync.ts` | `tc-crm-sync.ts` | Client/CRM sync |
| `re-live.ts` | `tc-live.ts` | Live agent/chat |
| `re-map.ts` | `tc-map.ts` | Jurisdiction/area map |
| `re-areas.ts` | `tc-areas.ts` | Jurisdiction data |

### 2.1 New lib files (apps/api/src/lib/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `tc-ops.ts` | 698 lines | Tax operations engine |
| `tc-feedback.ts` | (route, see routes) | — |
| `tc-case-tools.ts` | 970 lines | Case AI tools (agent tool registry) |
| `tc-audit-workflows.ts` | 563 lines | Audit automation workflows |
| `tc-crm-sync.ts` | 92 lines | CRM native sync |
| `tc-live.ts` | 54 lines | Live agent |
| `tc-map.ts` | 79 lines | Jurisdiction map |
| `tc-areas.ts` | 17 lines | Jurisdiction data |

Modified lib files: `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

### 2.2 New route files (apps/api/src/routes/)

| File | Approx size | Purpose |
|------|-----------|---------|
| `tc-feedback.ts` | 124 lines | Client feedback CRUD + audience |
| `tc-audits.ts` | 66 lines | Audit pipeline API |
| `tc-ops.ts` | 15 lines | Ops route |
| `tc-entities.ts` | 64 lines | Tax entity/client API |
| `tc-staff.ts` | 58 lines | Staff/assignee access API |
| `tc-webhooks.ts` | 83 lines | Webhooks |

Modified route files: `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9), `workspace-settings.ts` (already present)

### 2.3 New DB migrations (apps/api/src/db/migrations/)

| Migration | Purpose |
|-----------|---------|
| `0027_tc_entities_audits_staff.sql` | Entities, audits, staff tables |
| `0028_tc_case_model_v2.sql` | Case model v2 |
| `0029_tc_case_automation_pause.sql` | Case automation pause |
| `0030_tc_case_settings.sql` | Case settings |
| `0031_tc_case_cadence.sql` | Case cadence |
| `0032_tc_case_notifications.sql` | Case notifications |
| `0033_tc_staff_access.sql` | Staff access |
| `0034_tc_web_push.sql` | Web push |
| `0035_tc_maintenance.sql` | Maintenance |
| `0036_tc_records.sql` | Records |
| `0037_tc_feedback.sql` | Feedback |
| `0038_tc_feedback_audience.sql` | Feedback audience |

Migration 0026: check existing `0026` on domain 3 before adding `0027`.

### 2.4 New test files (payload_api/)

| Test file | Purpose |
|-----------|---------|
| `payload_api/feedback/test_tc_feedback.py` | Taxation feedback tests |
| `payload_api/tc_cases/test_env_config.py` | Env config |
| `payload_api/tc_cases/test_tc_case_replies.py` | Case replies |
| `payload_api/tc_cases/test_tc_ai_call.py` | AI call |
| `payload_api/tc_cases/test_tc_ai_replies.py` | AI replies |
| `payload_api/tc_cases/test_tc_analytics.py` | Analytics |
| `payload_api/tc_cases/test_tc_approval.py` | Approval |
| `payload_api/tc_cases/test_tc_cadence.py` | Cadence |
| `payload_api/tc_cases/test_tc_channels.py` | Channels |
| `payload_api/tc_cases/test_tc_chat_commands.py` | Chat commands |
| `payload_api/tc_cases/test_tc_crm_native.py` | CRM native |
| `payload_api/tc_cases/test_tc_audit_flow.py` | Audit flow |
| `payload_api/tc_cases/test_tc_enrichment.py` | Enrichment |
| `payload_api/tc_cases/test_tc_gods_eye.py` | God's eye |
| `payload_api/tc_cases/test_tc_case_tools.py` | Case tools |
| `payload_api/tc_cases/test_tc_cases.py` | Cases |
| `payload_api/tc_cases/test_tc_live_agent.py` | Live agent |
| `payload_api/tc_cases/test_tc_llm_fallback.py` | LLM fallback |
| `payload_api/tc_cases/test_tc_m22.py` | M22 |
| `payload_api/tc_cases/test_tc_m28_m29.py` | M28/M29 |
| `payload_api/tc_cases/test_tc_observability.py` | Observability |
| `payload_api/tc_cases/test_tc_outreach.py` | Outreach |
| `payload_api/tc_cases/test_tc_push.py` | Push |
| `payload_api/tc_cases/test_tc_rules.py` | Rules |
| `payload_api/tc_cases/test_tc_safety_evals.py` | Safety evals |
| `payload_api/tc_cases/test_tc_self_improve.py` | Self-improve |
| `payload_api/tc_cases/test_tc_settings.py` | Settings |
| `payload_api/tc_cases/test_tc_settings_reset.py` | Settings reset |
| `payload_api/tc_cases/test_tc_notifications.py` | Notifications |
| `payload_api/tc_cases/test_tc_voice.py` | Voice |
| `payload_api/tc_cases/test_tc_workflows.py` | Workflows |
| `payload_api/tc_ops/test_tc_ops.py` | Ops |

---

## 3. Implementation order (backend slices only)

### Phase A — Foundation infra

**A1. Feedback route + lib** — `apps/api/src/routes/tc-feedback.ts` + migrations `0037_tc_feedback.sql`, `0038_tc_feedback_audience.sql`
- Client feedback CRUD + audience
- Depends on: self-improve (already present)

### Phase B — Taxation case/audit domain

**B1. Case/audit data model migrations** — `0027_tc_entities_audits_staff.sql`, `0028_tc_case_model_v2.sql`, `0030_tc_case_settings.sql`, `0031_tc_case_cadence.sql`, `0033_tc_staff_access.sql`

**B2. Case lib files** — `tc-ops.ts`, `tc-case-tools.ts`, `tc-audit-workflows.ts`, `tc-crm-sync.ts`, `tc-live.ts`, `tc-map.ts`, `tc-areas.ts`

**B3. Case routes** — `tc-cases.ts` (new), `tc-audits.ts`, `tc-entities.ts`, `tc-staff.ts`, `tc-ops.ts`, `tc-webhooks.ts`

**B4. Automation pause + settings + notifications** — `0029_tc_case_automation_pause.sql`, `0032_tc_case_notifications.sql`, `0034_tc_web_push.sql`, `0035_tc_maintenance.sql`, `0036_tc_records.sql`

**B5. Case tests** — `payload_api/tc_cases/test_tc_*.py` + `payload_api/tc_ops/test_tc_ops.py`

### Phase C — Modified/existing files

**C1. Lib modifications** — `ai.ts`, `data-retention.ts`, `executors.ts`, `harness2-playbooks.ts`, `playbook-schedule.ts`, `worker.ts`, `workflow-runs.ts`

**C2. Route modifications** — `agent-tools.ts`, `auth.ts`, `browser-sessions.ts`, `chat-v1.ts`, `computer-sessions.ts`, `health.ts`, `me.ts`, `notifications.ts`, `shell.ts`

---

## 4. Step entries for Docs/steps.md

Add section **"Full AI Agent Backend — Domain 3 Taxation & Auditing (backend only)"**:

```
## Full AI Agent Backend — Phase A1: Feedback route + lib (Domain 3)

> Scope (smallest complete): additive `apps/api/src/routes/tc-feedback.ts` + migrations `0037_tc_feedback.sql`, `0038_tc_feedback_audience.sql`; backend only, no UI.
> Gate: docs aligned before code; no Plan_Backend.md changes.

1. Route/lib: implement tc-feedback.ts; add feedback migrations.
2. Static: `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build`.
3. Test: `payload_api/feedback/test_tc_feedback.py` smoke; regression Step 11/12/13/14/15/16.
4. Evidence in Docs/test.md, status in Docs/implement.md.
```

(Repeat for B1–C2 with taxation file scope.)

---

## 5. Test entries for Docs/test.md

Add section **"Full AI Agent Backend — Domain 3 Taxation & Auditing"** table:

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|----|------|-----------------|----------|--------|-----------------|
| TC-01 | Feedback smoke | `payload_api/feedback/test_tc_feedback.py` | All pass | [ ] | New |
| TC-02 | Case tools smoke | `payload_api/tc_cases/test_tc_case_tools.py` | All pass | [ ] | New |
| TC-03 | Audit workflows smoke | `payload_api/tc_cases/test_tc_workflows.py` | All pass | [ ] | New |
| TC-04 | Self-improve smoke | `payload_api/tc_cases/test_tc_self_improve.py` | All pass | [ ] | New |
| TC-05 | Live agent smoke | `payload_api/tc_cases/test_tc_live_agent.py` | All pass | [ ] | New |
| TC-XX | Regression Step 11 | `payload_api/step11/test_step11.py` | 12/12 PASS | [ ] | Regression |
| TC-XX | Static | `pnpm --filter @helm/api typecheck && build` | Both pass | [ ] | Each slice |

---

## 6. Progress tracking for Docs/implement.md

```
## Full AI Agent Backend — Domain 3 Taxation & Auditing (PLANNED, backend only, not started)

### Already present
- Lib: observability.ts, push.ts, self-improve.ts, re-areas.ts, re-crm-sync.ts, re-lead-commands.ts, re-lead-tools.ts, re-lead-workflows.ts, re-live.ts, re-map.ts
- Routes: re-deals.ts, re-leads.ts, re-properties.ts, re-team.ts, re-webhooks.ts, workspace-settings.ts
- Tax-specific: tax-case.ts, tax-intake.ts, tax-notices.ts, test_tax_agent_workspace.py

### Missing techs
- Lib: tc-ops.ts, tc-case-tools.ts, tc-audit-workflows.ts, tc-crm-sync.ts, tc-live.ts, tc-map.ts, tc-areas.ts
- Routes: tc-feedback.ts, tc-audits.ts, tc-ops.ts, tc-entities.ts, tc-staff.ts, tc-webhooks.ts
- Migrations: 0027–0038 (tc_*)
- Tests: payload_api/tc_cases/test_tc_*.py, payload_api/tc_ops/test_tc_ops.py, payload_api/feedback/test_tc_feedback.py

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

**Next step:** User must explicitly authorize the first slice (recommend Phase A1: Feedback route + lib) before any code is written.
