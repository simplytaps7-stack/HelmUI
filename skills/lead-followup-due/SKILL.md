---
name: lead-followup-due
description: Run due and overdue follow-ups in priority order.
version: 1.0.0
tags: [real-estate, lead, a7]
---

# lead-followup-due

Workflow: **A7** · Used by: Agent

Run due and overdue follow-ups in priority order.

## Run
`/workflow follow-up-due  or  /workflow A7`

## Steps (registry tools, in order)
1. lead_next_actions (rank by SLA, viewing today, overdue, deal stage, priority)
2. lead_followups_run (day 1/3/7/14/30/60/90 cadence)

## Output
Per-lead outcome: sent / deferred (window, cap) / stopped (consent, opt-out) / skipped (human took over).

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
