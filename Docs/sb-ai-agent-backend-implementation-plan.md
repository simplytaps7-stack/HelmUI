# Full AI Agent Backend Implementation Plan — Domain 2 Small Business (Backend only)

**Branch:** `Domain-Plan-02-Small-Business-Workspace` (work branch: `claude/intelligent-faraday-9hezuo`)  
**Reference:** `Domain-Plan-08-Lawer-AI-Agent-Workspace` (its agent backend is a real-estate one: leads, properties, viewings)  
**Domain:** Small Businesses & Professionals — backend only (no UI changes)  
**Status:** go-ahead given by the user on 2026-12-24 ("see and start making progress"). Progress is in section 6.  
**Gate rule:** Follow `Docs/implement.md`. `Plan_Backend.md` is read-only (never change).

---

## 1. Current state before this work (checked in code, 2026-12-24)

| Area | Already on this branch | Missing |
|------|------------------------|---------|
| Leads | `routes/re-leads.ts` (CRUD, 7 stages), table `re_leads` | scoring, assignment, SLA, consent, cadence, settings, analytics, import/export |
| Channels | `lib/channels.ts`, `routes/channels.ts`: WhatsApp, SMS, Telegram, calls, HubSpot/CRM webhook, all behind approval cards | reply drafts, voice notes, WhatsApp templates and receipts, AI call, Salesforce/Zoho |
| Push, env loader, AI fallback | done (0028, shared core update) | — |
| Observability, self-improvement, feedback, deals, services, team, operations engine, live voice agent, map, workspace settings | — | all |

Migrations on this branch end at `0029_client_channels`, so new ones start at `0030` (the earlier draft of this plan used 0027–0038, which are taken).

## 2. Decisions

1. **Approval first, always.** The reference can send to clients on its own. The Small Business screens promise "Nothing is sent outside your workspace until you approve it", so here every message, call and CRM update is an approval card. Automation prepares cards; it never sends.
2. **The 7 stored stages stay** (`new, qualified, follow_up, viewing, negotiation, won, lost`; the UI shows Meeting and Proposal for two of them). The reference's extra stages map to these: contacting/contacted → `new` + contact state; nurturing/dormant → `follow_up`; offer/closing → `negotiation`.
3. **Reuse `lib/channels.ts`** for all sending and receiving. No second sender, poller or webhook set.
4. **Real-estate parts are replaced, not copied:** properties → services, viewing → meeting, offer → proposal, Dubai areas → the owner's own service areas, AED → the owner's currency, property catalog N1–N36 → the 12 Small Business workflows.
5. **Not ported:** demo login, relaxed Google sign-in state check, broker/agent roles in the UI (backend team access is ported).

## 3. File map

| Reference | Small Business |
|-----------|----------------|
| `routes/re-leads.ts` (model part) | `lib/sb-leads.ts`; `routes/re-leads.ts` keeps its address and answers |
| `lib/re-lead-tools.ts` | `lib/sb-lead-tools.ts` |
| `lib/re-lead-workflows.ts` | `lib/sb-lead-workflows.ts` |
| `lib/re-lead-commands.ts` | `lib/sb-lead-commands.ts` |
| `lib/re-ops.ts` | `lib/sb-ops.ts` (invoices, vendors, contracts, onboarding, reports) |
| `lib/re-crm-sync.ts`, `routes/re-webhooks.ts` | `lib/channels.ts`, `routes/channels.ts` |
| `lib/re-map.ts`, `lib/re-areas.ts` | `lib/sb-map.ts` |
| `lib/re-live.ts`, `live-agent.ts` | `lib/sb-live.ts`, `live-agent.ts` |
| `routes/re-deals.ts`, `re-properties.ts`, `re-team.ts`, `re-ops.ts` | `routes/sb.ts` (`/v1/sb/deals`, `/services`, `/team`, `/records`, `/invoices`, `/workflows`, `/settings`, `/analytics`, `/map`, `/live-session`) |
| `lib/observability.ts`, `lib/self-improve.ts`, `routes/feedback.ts`, `routes/workspace-settings.ts` | same names |
| migrations 0027–0038 | `0030_sb_agent_backend` |

## 4. Slices

- **A. Foundation:** observability tools, run audit export, self-improvement tools, feedback.
- **B. Leads and operations:** data model, tools, cadence, reply drafts, rules, outreach, enrichment, analytics, team, deals, services, CRM adapters, AI call, voice notes, map, live agent, operations engine and playbooks.
- **C. Wiring:** worker, tool registry, chat commands, retention, Harness 2, workspace settings, env.

## 5. Tests

- `payload_api/sb_leads/test_sb_leads.py` — model, settings, tools, cadence, commands, analytics, team, observability, self-improvement.
- `payload_api/sb_leads/test_sb_channels_ai.py` — reply drafts, voice notes, templates, receipts, AI call and email replies against a fake provider.
- `payload_api/sb_ops/test_sb_ops.py` — the 12 workflows and the operations engine.
- `payload_api/feedback/test_sb_feedback.py` — feedback and workspace settings.
- Regressions: Steps 11–16, core_c1, governance, harness2, re_leads, channels, shared fixes, small business UI smoke.

## 6. Progress

See `Docs/implement.md` ("Domain 2 (Small Business) - Full AI agent backend") for status and `Docs/test.md` for evidence.

---

## 7. Constraints / non-negotiables (from implement.md)

- **Additive only:** Steps 0–20 remain signed off; do not modify existing signed-off behavior.
- **Backend only:** No UI/frontend changes. Libs, routes, migrations, tests only.
- **No new orchestration engine:** No LangGraph, Temporal, Hermes, or second tool registry/worker. Reuse existing DB+worker, agent-runtime, Step 3 approvals/audits, Step 11 tool registry.
- **No Plan_Backend.md changes** unless user explicitly says ok.
- **Owner-scope:** All new routes/tables owner-scoped by `user_id`; unauth → 401; cross-user → 404.
- **No fake persistence:** No fabricated events/evidence/outcomes.
- **Gate per slice:** docs aligned → code → static → tests → evidence → implement.md update → user sign-off → next slice.
